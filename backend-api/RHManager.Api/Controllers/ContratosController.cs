using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Domain;
using RHManager.Api.Dtos;
using RHManager.Api.Services;

namespace RHManager.Api.Controllers;

[ApiController]
[Authorize]
public class ContratosController(AppDbContext db, ContratoPdfService pdf, AlmacenamientoService almacen, AuditoriaService auditoria,
    NotificacionService notif) : ControllerBase
{
    public const int DiasAlertaVencimiento = 30;

    public static (string Estado, int? Dias) CalcularEstado(Contrato c, DateOnly hoy)
    {
        if (c.Cancelado) return ("Cancelado", null);
        if (c.FechaVencimiento is not { } v) return ("Vigente", null);
        var dias = v.DayNumber - hoy.DayNumber;
        if (dias < 0) return ("Vencido", dias);
        return (dias <= DiasAlertaVencimiento ? "Por vencer" : "Vigente", dias);
    }

    private static ContratoDto ADto(Contrato c, bool tienePdf)
    {
        var (estado, dias) = CalcularEstado(c, DateOnly.FromDateTime(DateTime.Today));
        return new(c.Id, c.Folio, c.EmpleadoId, c.Empleado.NumeroEmpleado, c.Empleado.NombreCompleto, c.Empleado.Departamento.Nombre,
            c.Tipo, Etiquetas.De(c.Tipo), c.FechaInicio, c.FechaVencimiento, c.Salario, estado, dias, c.Cancelado, c.Observaciones,
            c.PlantillaId, tienePdf);
    }

    private IQueryable<Contrato> Base() => db.Contratos.Include(c => c.Empleado).ThenInclude(e => e.Departamento);

    public static async Task<List<ContratoDto>> ListaAsync(AppDbContext db, IQueryable<Contrato> q)
    {
        var lista = await q.AsNoTracking().OrderByDescending(c => c.FechaInicio).ToListAsync();
        var ids = lista.Select(c => c.Id).ToList();
        var conPdf = (await db.Documentos.Where(d => d.ContratoId != null && ids.Contains(d.ContratoId.Value))
            .Select(d => d.ContratoId!.Value).Distinct().ToListAsync()).ToHashSet();
        return lista.Select(c => ADto(c, conPdf.Contains(c.Id))).ToList();
    }

    [HttpGet("api/contratos")]
    public async Task<List<ContratoDto>> Listar([FromQuery] string? estado, [FromQuery] int? empleadoId,
        [FromQuery] TipoContrato? tipo, [FromQuery] string? busqueda)
    {
        var q = Base();
        // Los empleados solo ven sus propios contratos.
        var propio = User.EmpleadoId();
        if (!User.TienePermiso(Permisos.ContratosVer))
            q = q.Where(c => c.EmpleadoId == propio);
        else if (empleadoId is not null) q = q.Where(c => c.EmpleadoId == empleadoId);

        if (tipo is not null) q = q.Where(c => c.Tipo == tipo);
        if (!string.IsNullOrWhiteSpace(busqueda))
        {
            var t = busqueda.Trim().ToLower();
            q = q.Where(c => c.Folio.ToLower().Contains(t) || c.Empleado.NumeroEmpleado.ToLower().Contains(t)
                             || (c.Empleado.Nombres + " " + c.Empleado.ApellidoPaterno).ToLower().Contains(t));
        }
        var hoy = DateOnly.FromDateTime(DateTime.Today);
        var limite = hoy.AddDays(DiasAlertaVencimiento);
        q = (estado?.ToLowerInvariant()) switch
        {
            "vigentes" => q.Where(c => !c.Cancelado && (c.FechaVencimiento == null || c.FechaVencimiento >= hoy)),
            "vencidos" => q.Where(c => !c.Cancelado && c.FechaVencimiento != null && c.FechaVencimiento < hoy),
            "porvencer" => q.Where(c => !c.Cancelado && c.FechaVencimiento != null && c.FechaVencimiento >= hoy && c.FechaVencimiento <= limite),
            "cancelados" => q.Where(c => c.Cancelado),
            _ => q,
        };
        return await ListaAsync(db, q);
    }

    [HttpGet("api/contratos/por-vencer")]
    [Authorize(Policy = Permisos.ContratosVer)]
    public Task<List<ContratoDto>> PorVencer([FromQuery] int dias = DiasAlertaVencimiento) => PorVencerAsync(db, dias);

    public static async Task<List<ContratoDto>> PorVencerAsync(AppDbContext db, int dias = DiasAlertaVencimiento)
    {
        var hoy = DateOnly.FromDateTime(DateTime.Today);
        var limite = hoy.AddDays(Math.Clamp(dias, 1, 365));
        var lista = await ListaAsync(db, db.Contratos.Include(c => c.Empleado).ThenInclude(e => e.Departamento)
            .Where(c => !c.Cancelado && c.Empleado.Estado == EstadoLaboral.Activo
            && c.FechaVencimiento != null && c.FechaVencimiento >= hoy && c.FechaVencimiento <= limite));
        return lista.OrderBy(c => c.FechaVencimiento).ToList();
    }

    [HttpGet("api/contratos/{id:int}")]
    public async Task<ContratoDto> Obtener(int id)
    {
        var c = await CargarAutorizadoAsync(id);
        return ADto(c, await db.Documentos.AnyAsync(d => d.ContratoId == id));
    }

    [HttpPost("api/contratos")]
    [Authorize(Policy = Permisos.ContratosGestionar)]
    public async Task<ActionResult<ContratoDto>> Crear(ContratoGuardarDto dto)
    {
        var emp = await db.Empleados.FindAsync(dto.EmpleadoId) ?? throw new ReglaNegocioException("El empleado no existe.");
        if (emp.Estado != EstadoLaboral.Activo) throw new ReglaNegocioException("No se puede registrar un contrato a un empleado inactivo.");
        await ValidarPlantillaAsync(dto.PlantillaId);

        var c = new Contrato
        {
            Folio = await SiguienteFolioAsync(), EmpleadoId = dto.EmpleadoId, Tipo = dto.Tipo!.Value, FechaInicio = dto.FechaInicio!.Value,
            FechaVencimiento = dto.FechaVencimiento, Salario = dto.Salario, PlantillaId = dto.PlantillaId,
            Observaciones = dto.Observaciones?.Trim(), CreadoPorId = User.UsuarioId(),
        };
        db.Contratos.Add(c);
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("CREAR", "Contrato", c.Id, $"{c.Folio} - {emp.NumeroEmpleado}");
        return StatusCode(201, await Obtener(c.Id));
    }

    [HttpPut("api/contratos/{id:int}")]
    [Authorize(Policy = Permisos.ContratosGestionar)]
    public async Task<ContratoDto> Actualizar(int id, ContratoGuardarDto dto)
    {
        var c = await db.Contratos.FindAsync(id) ?? throw new NoEncontradoException("Contrato no encontrado.");
        if (c.Cancelado) throw new ReglaNegocioException("Un contrato cancelado no puede modificarse.");
        if (dto.EmpleadoId != c.EmpleadoId) throw new ReglaNegocioException("No se puede cambiar el empleado de un contrato existente.");
        await ValidarPlantillaAsync(dto.PlantillaId);
        c.Tipo = dto.Tipo!.Value; c.FechaInicio = dto.FechaInicio!.Value; c.FechaVencimiento = dto.FechaVencimiento;
        c.Salario = dto.Salario; c.PlantillaId = dto.PlantillaId; c.Observaciones = dto.Observaciones?.Trim();
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ACTUALIZAR", "Contrato", c.Id, c.Folio);
        return await Obtener(id);
    }

    [HttpPost("api/contratos/{id:int}/cancelar")]
    [Authorize(Policy = Permisos.ContratosGestionar)]
    public async Task<IActionResult> Cancelar(int id)
    {
        var c = await db.Contratos.FindAsync(id) ?? throw new NoEncontradoException("Contrato no encontrado.");
        c.Cancelado = true;
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("CANCELAR", "Contrato", c.Id, c.Folio);
        return NoContent();
    }

    /// <summary>Genera el PDF a partir de la plantilla y lo guarda en el expediente del empleado.</summary>
    [HttpPost("api/contratos/{id:int}/generar-pdf")]
    [Authorize(Policy = Permisos.ContratosGestionar)]
    public async Task<ActionResult<DocumentoDto>> GenerarPdf(int id)
    {
        var c = await db.Contratos.Include(x => x.Empleado).ThenInclude(e => e.Departamento)
                    .Include(x => x.Empleado).ThenInclude(e => e.Puesto).Include(x => x.Empleado).ThenInclude(e => e.Expediente)
                    .FirstOrDefaultAsync(x => x.Id == id) ?? throw new NoEncontradoException("Contrato no encontrado.");
        var plantilla = await ResolverPlantillaAsync(c);
        var bytes = pdf.Generar(plantilla, c, c.Empleado);
        var (ruta, tipo, tam) = await almacen.GuardarGeneradoAsync(c.EmpleadoId, bytes);

        c.Empleado.Expediente ??= new Expediente { EmpleadoId = c.EmpleadoId };
        var previos = await db.Documentos.Where(d => d.ContratoId == id).ToListAsync();
        db.Documentos.RemoveRange(previos);
        var doc = new Documento
        {
            Expediente = c.Empleado.Expediente, Tipo = TipoDocumento.ContratoLaboral, NombreArchivo = $"Contrato_{c.Folio}.pdf",
            RutaAlmacenada = ruta, ContentType = tipo, TamanoBytes = tam, CargadoPorId = User.UsuarioId(),
            Estado = EstadoValidacion.Validado, VisibleParaEmpleado = true, ContratoId = c.Id,
            Observaciones = "Generado automáticamente desde plantilla de demostración",
        };
        db.Documentos.Add(doc);
        await db.SaveChangesAsync();
        foreach (var p in previos) almacen.Eliminar(p.RutaAlmacenada);

        await auditoria.RegistrarAsync("GENERAR_PDF", "Contrato", c.Id, c.Folio);
        await notif.NotificarEmpleadoAsync(c.EmpleadoId, "Contrato disponible", $"Su contrato {c.Folio} ya está disponible para descarga.", "info");
        await db.Entry(doc).Reference(d => d.CargadoPor).LoadAsync();
        return StatusCode(201, DocumentosController.ADto(doc, c.EmpleadoId));
    }

    [HttpGet("api/contratos/{id:int}/descargar")]
    public async Task<IActionResult> Descargar(int id, [FromQuery] bool enLinea = false)
    {
        var c = await CargarAutorizadoAsync(id);
        var doc = await db.Documentos.Where(d => d.ContratoId == id).OrderByDescending(d => d.FechaCarga).FirstOrDefaultAsync();
        if (doc is null) throw new NoEncontradoException("El contrato aún no tiene un PDF generado.");
        Response.Headers.CacheControl = "no-store";
        await auditoria.RegistrarAsync("DESCARGAR_CONTRATO", "Contrato", c.Id, c.Folio);
        var stream = almacen.Abrir(doc.RutaAlmacenada);
        return enLinea ? File(stream, doc.ContentType) : File(stream, doc.ContentType, doc.NombreArchivo);
    }

    // ---------- Plantillas ----------
    [HttpGet("api/plantillas-contrato")]
    [Authorize(Policy = Permisos.ContratosVer)]
    public async Task<List<PlantillaDto>> Plantillas() =>
        (await db.PlantillasContrato.AsNoTracking().OrderBy(p => p.Nombre).ToListAsync())
        .Select(APlantilla).ToList();

    [HttpGet("api/plantillas-contrato/marcadores")]
    [Authorize(Policy = Permisos.ContratosVer)]
    public string[] Marcadores() => ContratoPdfService.Marcadores;

    [HttpPost("api/plantillas-contrato")]
    [Authorize(Policy = Permisos.ContratosGestionar)]
    public async Task<ActionResult<PlantillaDto>> CrearPlantilla(PlantillaGuardarDto dto)
    {
        var p = new PlantillaContrato();
        AplicarPlantilla(p, dto);
        db.PlantillasContrato.Add(p);
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("CREAR", "PlantillaContrato", p.Id, p.Nombre);
        return StatusCode(201, APlantilla(p));
    }

    [HttpPut("api/plantillas-contrato/{id:int}")]
    [Authorize(Policy = Permisos.ContratosGestionar)]
    public async Task<PlantillaDto> ActualizarPlantilla(int id, PlantillaGuardarDto dto)
    {
        var p = await db.PlantillasContrato.FindAsync(id) ?? throw new NoEncontradoException("Plantilla no encontrada.");
        AplicarPlantilla(p, dto);
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ACTUALIZAR", "PlantillaContrato", p.Id, p.Nombre);
        return APlantilla(p);
    }

    private static PlantillaDto APlantilla(PlantillaContrato p) =>
        new(p.Id, p.Nombre, p.TipoContrato, Etiquetas.De(p.TipoContrato), p.Contenido, p.EsDemostracion, p.Activa, p.ActualizadaEn);

    private static void AplicarPlantilla(PlantillaContrato p, PlantillaGuardarDto d)
    {
        p.Nombre = d.Nombre.Trim(); p.TipoContrato = d.TipoContrato!.Value; p.Contenido = d.Contenido;
        p.EsDemostracion = d.EsDemostracion; p.Activa = d.Activa; p.ActualizadaEn = DateTime.UtcNow;
    }

    // ---------- auxiliares ----------
    private async Task<Contrato> CargarAutorizadoAsync(int id)
    {
        var c = await Base().AsNoTracking().FirstOrDefaultAsync(x => x.Id == id) ?? throw new NoEncontradoException("Contrato no encontrado.");
        if (!User.TienePermiso(Permisos.ContratosVer) && User.EmpleadoId() != c.EmpleadoId)
            throw new ProhibidoException("Solo puede consultar sus propios contratos.");
        return c;
    }

    private async Task ValidarPlantillaAsync(int? plantillaId)
    {
        if (plantillaId is not null && !await db.PlantillasContrato.AnyAsync(p => p.Id == plantillaId && p.Activa))
            throw new ReglaNegocioException("La plantilla seleccionada no existe o está inactiva.");
    }

    private async Task<PlantillaContrato> ResolverPlantillaAsync(Contrato c)
    {
        if (c.PlantillaId is not null)
        {
            var p = await db.PlantillasContrato.FindAsync(c.PlantillaId);
            if (p is { Activa: true }) return p;
        }
        return await db.PlantillasContrato.Where(p => p.Activa && p.TipoContrato == c.Tipo).OrderBy(p => p.Id).FirstOrDefaultAsync()
               ?? await db.PlantillasContrato.Where(p => p.Activa).OrderBy(p => p.Id).FirstOrDefaultAsync()
               ?? throw new ReglaNegocioException("No hay plantillas de contrato activas. Cree una plantilla primero.");
    }

    private async Task<string> SiguienteFolioAsync()
    {
        var anio = DateTime.Today.Year;
        var prefijo = $"CT-{anio}-";
        var folios = await db.Contratos.Where(c => c.Folio.StartsWith(prefijo)).Select(c => c.Folio).ToListAsync();
        var max = folios.Select(f => int.TryParse(f[prefijo.Length..], out var n) ? n : 0).DefaultIfEmpty(0).Max();
        return $"{prefijo}{max + 1:D4}";
    }
}
