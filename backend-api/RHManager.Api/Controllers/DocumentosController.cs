using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Domain;
using RHManager.Api.Dtos;
using RHManager.Api.Services;

namespace RHManager.Api.Controllers;

public class SubirDocumentoDto
{
    [Required(ErrorMessage = "Seleccione un archivo.")]
    public IFormFile Archivo { get; set; } = null!;
    [Required(ErrorMessage = "El tipo de documento es obligatorio.")]
    public TipoDocumento? Tipo { get; set; }
    [StringLength(500)] public string? Observaciones { get; set; }
    public bool VisibleParaEmpleado { get; set; } = true;
}

public record PendienteDocumentacionDto(int EmpleadoId, string NumeroEmpleado, string Empleado, string Departamento, string[] Faltantes);

[ApiController]
[Authorize]
public class DocumentosController(AppDbContext db, AlmacenamientoService almacen, AuditoriaService auditoria, NotificacionService notif) : ControllerBase
{
    public static DocumentoDto ADto(Documento d, int empleadoId) => new(d.Id, empleadoId, d.Tipo, Etiquetas.De(d.Tipo), d.NombreArchivo,
        d.ContentType, d.TamanoBytes, d.FechaCarga, d.CargadoPor?.NombreCompleto, d.Estado, Etiquetas.De(d.Estado), d.Observaciones,
        d.VisibleParaEmpleado, d.ContratoId);

    /// <summary>Empleados activos con documentos obligatorios faltantes (o rechazados). Se usa también en el dashboard.</summary>
    public static async Task<List<PendienteDocumentacionDto>> CalcularPendientesAsync(AppDbContext db, int? soloEmpleadoId = null)
    {
        var empleados = await db.Empleados.AsNoTracking()
            .Where(e => e.Estado == EstadoLaboral.Activo && (soloEmpleadoId == null || e.Id == soloEmpleadoId))
            .Select(e => new { e.Id, e.NumeroEmpleado, e.Nombres, e.ApellidoPaterno, e.ApellidoMaterno, Depto = e.Departamento.Nombre })
            .ToListAsync();
        var docs = await db.Documentos.AsNoTracking().Where(d => d.Estado != EstadoValidacion.Rechazado)
            .Select(d => new { d.Expediente.EmpleadoId, d.Tipo }).ToListAsync();
        var porEmpleado = docs.GroupBy(d => d.EmpleadoId).ToDictionary(g => g.Key, g => g.Select(x => x.Tipo).ToHashSet());

        var resultado = new List<PendienteDocumentacionDto>();
        foreach (var e in empleados)
        {
            var tiene = porEmpleado.GetValueOrDefault(e.Id) ?? [];
            var faltantes = Etiquetas.DocumentosRequeridos.Where(t => !tiene.Contains(t)).Select(Etiquetas.De).ToArray();
            if (faltantes.Length > 0)
                resultado.Add(new PendienteDocumentacionDto(e.Id, e.NumeroEmpleado,
                    string.Join(' ', new[] { e.Nombres, e.ApellidoPaterno, e.ApellidoMaterno }.Where(s => !string.IsNullOrWhiteSpace(s))), e.Depto, faltantes));
        }
        return resultado.OrderByDescending(r => r.Faltantes.Length).ThenBy(r => r.Empleado).ToList();
    }

    private bool PuedeVerEmpleado(int empleadoId) => User.TienePermiso(Permisos.ExpedientesVer) || User.EmpleadoId() == empleadoId;

    [HttpGet("api/empleados/{empleadoId:int}/expediente")]
    public async Task<ExpedienteDto> Expediente(int empleadoId)
    {
        // Control de acceso: un empleado jamás puede abrir un expediente ajeno.
        if (!PuedeVerEmpleado(empleadoId)) throw new ProhibidoException("Solo puede consultar su propio expediente.");
        var e = await db.Empleados.AsNoTracking().Include(x => x.Expediente).FirstOrDefaultAsync(x => x.Id == empleadoId)
                ?? throw new NoEncontradoException("Empleado no encontrado.");
        var esPersonal = User.TienePermiso(Permisos.ExpedientesVer);

        var docs = e.Expediente is null ? [] : await db.Documentos.AsNoTracking().Include(d => d.CargadoPor)
            .Where(d => d.ExpedienteId == e.Expediente.Id && (esPersonal || d.VisibleParaEmpleado))
            .OrderByDescending(d => d.FechaCarga).ToListAsync();
        var pendientes = await CalcularPendientesAsync(db, empleadoId);
        return new ExpedienteDto(e.Expediente?.Id, e.Id, e.NombreCompleto, docs.Select(d => ADto(d, e.Id)).ToList(),
            pendientes.FirstOrDefault()?.Faltantes ?? []);
    }

    [HttpGet("api/expedientes/pendientes")]
    [Authorize(Policy = Permisos.ExpedientesVer)]
    public async Task<List<PendienteDocumentacionDto>> Pendientes() => await CalcularPendientesAsync(db);

    [HttpPost("api/empleados/{empleadoId:int}/documentos")]
    [Authorize(Policy = Permisos.ExpedientesGestionar)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(15 * 1024 * 1024)]
    public async Task<ActionResult<DocumentoDto>> Subir(int empleadoId, [FromForm] SubirDocumentoDto dto)
    {
        var emp = await db.Empleados.Include(x => x.Expediente).FirstOrDefaultAsync(x => x.Id == empleadoId)
                  ?? throw new NoEncontradoException("Empleado no encontrado.");
        emp.Expediente ??= new Expediente { EmpleadoId = empleadoId };

        if (dto.Archivo.Length > almacen.MaximoBytes)
            throw new ReglaNegocioException($"El archivo excede el tamaño máximo de {almacen.MaximoBytes / 1024 / 1024} MB.");
        await using var ms = new MemoryStream();
        await dto.Archivo.CopyToAsync(ms);
        var nombre = Path.GetFileName(dto.Archivo.FileName);
        if (nombre.Length > 255) nombre = nombre[^255..];
        var (ruta, contentType, tamano) = await almacen.GuardarAsync(empleadoId, nombre, ms.ToArray());

        var doc = new Documento
        {
            Expediente = emp.Expediente, Tipo = dto.Tipo!.Value, NombreArchivo = nombre, RutaAlmacenada = ruta, ContentType = contentType,
            TamanoBytes = tamano, CargadoPorId = User.UsuarioId(), Observaciones = dto.Observaciones?.Trim(),
            VisibleParaEmpleado = dto.VisibleParaEmpleado, Estado = EstadoValidacion.Pendiente,
        };
        db.Documentos.Add(doc);
        try { await db.SaveChangesAsync(); }
        catch { almacen.Eliminar(ruta); throw; }

        await auditoria.RegistrarAsync("SUBIR_DOCUMENTO", "Documento", doc.Id, $"{emp.NumeroEmpleado}: {Etiquetas.De(doc.Tipo)} ({nombre})");
        await db.Entry(doc).Reference(d => d.CargadoPor).LoadAsync();
        return StatusCode(201, ADto(doc, empleadoId));
    }

    [HttpGet("api/documentos/{id:int}/descargar")]
    public async Task<IActionResult> Descargar(int id, [FromQuery] bool enLinea = false)
    {
        var d = await db.Documentos.AsNoTracking().Include(x => x.Expediente).FirstOrDefaultAsync(x => x.Id == id)
                ?? throw new NoEncontradoException("Documento no encontrado.");
        var esPersonal = User.TienePermiso(Permisos.ExpedientesVer);
        // Un empleado solo accede a documentos propios marcados como visibles.
        if (!esPersonal && !(User.EmpleadoId() == d.Expediente.EmpleadoId && d.VisibleParaEmpleado))
            throw new ProhibidoException("No tiene autorización para acceder a este documento.");

        var stream = almacen.Abrir(d.RutaAlmacenada);
        Response.Headers.CacheControl = "no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        await auditoria.RegistrarAsync("DESCARGAR_DOCUMENTO", "Documento", d.Id, d.NombreArchivo);
        return enLinea ? File(stream, d.ContentType) : File(stream, d.ContentType, d.NombreArchivo);
    }

    [HttpPut("api/documentos/{id:int}/validacion")]
    [Authorize(Policy = Permisos.ExpedientesGestionar)]
    public async Task<DocumentoDto> Validar(int id, ValidarDocumentoDto dto)
    {
        var d = await db.Documentos.Include(x => x.Expediente).Include(x => x.CargadoPor).FirstOrDefaultAsync(x => x.Id == id)
                ?? throw new NoEncontradoException("Documento no encontrado.");
        if (dto.Estado == EstadoValidacion.Rechazado && string.IsNullOrWhiteSpace(dto.Observaciones))
            throw new ReglaNegocioException("Indique en las observaciones el motivo del rechazo.");
        d.Estado = dto.Estado;
        d.Observaciones = dto.Observaciones?.Trim();
        if (dto.VisibleParaEmpleado is { } v) d.VisibleParaEmpleado = v;
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("VALIDAR_DOCUMENTO", "Documento", d.Id, $"{Etiquetas.De(d.Tipo)} -> {Etiquetas.De(d.Estado)}");
        if (d.Estado == EstadoValidacion.Rechazado)
            await notif.NotificarEmpleadoAsync(d.Expediente.EmpleadoId, "Documento rechazado",
                $"Su documento «{Etiquetas.De(d.Tipo)}» fue rechazado: {d.Observaciones}", "advertencia");
        else if (d.Estado == EstadoValidacion.Validado && d.VisibleParaEmpleado)
            await notif.NotificarEmpleadoAsync(d.Expediente.EmpleadoId, "Documento validado",
                $"Su documento «{Etiquetas.De(d.Tipo)}» fue validado correctamente.", "exito");
        return ADto(d, d.Expediente.EmpleadoId);
    }

    [HttpDelete("api/documentos/{id:int}")]
    [Authorize(Policy = Permisos.ExpedientesGestionar)]
    public async Task<IActionResult> Eliminar(int id)
    {
        var d = await db.Documentos.FindAsync(id) ?? throw new NoEncontradoException("Documento no encontrado.");
        if (d.ContratoId is not null) throw new ReglaNegocioException("Los PDF de contratos se administran desde el módulo de contratos.");
        db.Documentos.Remove(d);
        await db.SaveChangesAsync();
        almacen.Eliminar(d.RutaAlmacenada);
        await auditoria.RegistrarAsync("ELIMINAR_DOCUMENTO", "Documento", id, d.NombreArchivo);
        return NoContent();
    }
}
