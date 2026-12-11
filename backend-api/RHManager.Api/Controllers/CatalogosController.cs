using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Domain;
using RHManager.Api.Dtos;
using RHManager.Api.Services;

namespace RHManager.Api.Controllers;

public record OpcionDto(string Valor, string Etiqueta);

[ApiController]
[Authorize]
public class CatalogosController(AppDbContext db, AuditoriaService auditoria) : ControllerBase
{
    /// <summary>Listas de valores con etiquetas en español para formularios y filtros.</summary>
    [HttpGet("api/catalogos")]
    public object Opciones() => new
    {
        tiposContrato = Enum.GetValues<TipoContrato>().Select(t => new OpcionDto(t.ToString(), Etiquetas.De(t))),
        tiposDocumento = Enum.GetValues<TipoDocumento>().Select(t => new OpcionDto(t.ToString(), Etiquetas.De(t))),
        estadosValidacion = Enum.GetValues<EstadoValidacion>().Select(t => new OpcionDto(t.ToString(), Etiquetas.De(t))),
        estadosLaborales = Enum.GetValues<EstadoLaboral>().Select(t => new OpcionDto(t.ToString(), Etiquetas.De(t))),
        documentosRequeridos = Etiquetas.DocumentosRequeridos.Select(t => new OpcionDto(t.ToString(), Etiquetas.De(t))),
    };

    // ---------- Departamentos ----------
    [HttpGet("api/departamentos")]
    [Authorize(Policy = Permisos.EmpleadosVer)]
    public async Task<IEnumerable<DepartamentoDto>> Departamentos([FromQuery] bool soloActivos = false)
    {
        var q = db.Departamentos.AsNoTracking().Where(d => !soloActivos || d.Activo);
        var lista = await q.OrderBy(d => d.Nombre).Select(d => new
        {
            d.Id, d.Nombre, d.Descripcion, d.Activo, d.ResponsableId,
            Responsable = d.Responsable == null ? null : d.Responsable.Nombres + " " + d.Responsable.ApellidoPaterno,
            TotalEmpleados = d.Empleados.Count(e => e.Estado == EstadoLaboral.Activo),
            TotalPuestos = d.Puestos.Count(),
        }).ToListAsync();
        return lista.Select(d => new DepartamentoDto(d.Id, d.Nombre, d.Descripcion, d.Activo, d.ResponsableId, d.Responsable, d.TotalEmpleados, d.TotalPuestos));
    }

    [HttpPost("api/departamentos")]
    [Authorize(Policy = Permisos.CatalogosGestionar)]
    public async Task<ActionResult<DepartamentoDto>> CrearDepartamento(DepartamentoGuardarDto dto)
    {
        var nombre = dto.Nombre.Trim();
        if (await db.Departamentos.AnyAsync(d => d.Nombre == nombre)) throw new ConflictoException("Ya existe un departamento con ese nombre.");
        await ValidarResponsableAsync(dto.ResponsableId);
        var d = new Departamento { Nombre = nombre, Descripcion = dto.Descripcion?.Trim(), ResponsableId = dto.ResponsableId, Activo = dto.Activo };
        db.Departamentos.Add(d);
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("CREAR", "Departamento", d.Id, d.Nombre);
        return StatusCode(201, (await Departamentos()).First(x => x.Id == d.Id));
    }

    [HttpPut("api/departamentos/{id:int}")]
    [Authorize(Policy = Permisos.CatalogosGestionar)]
    public async Task<DepartamentoDto> EditarDepartamento(int id, DepartamentoGuardarDto dto)
    {
        var d = await db.Departamentos.FindAsync(id) ?? throw new NoEncontradoException("Departamento no encontrado.");
        var nombre = dto.Nombre.Trim();
        if (await db.Departamentos.AnyAsync(x => x.Nombre == nombre && x.Id != id)) throw new ConflictoException("Ya existe un departamento con ese nombre.");
        await ValidarResponsableAsync(dto.ResponsableId);
        if (!dto.Activo && d.Activo && await db.Empleados.AnyAsync(e => e.DepartamentoId == id && e.Estado == EstadoLaboral.Activo))
            throw new ReglaNegocioException("No se puede desactivar un departamento con empleados activos. Reasigne primero a los empleados.");
        d.Nombre = nombre; d.Descripcion = dto.Descripcion?.Trim(); d.ResponsableId = dto.ResponsableId; d.Activo = dto.Activo;
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ACTUALIZAR", "Departamento", d.Id, d.Nombre);
        return (await Departamentos()).First(x => x.Id == id);
    }

    private async Task ValidarResponsableAsync(int? empleadoId)
    {
        if (empleadoId is null) return;
        var e = await db.Empleados.FindAsync(empleadoId) ?? throw new ReglaNegocioException("El responsable seleccionado no existe.");
        if (e.Estado != EstadoLaboral.Activo) throw new ReglaNegocioException("El responsable debe ser un empleado activo.");
    }

    // ---------- Puestos ----------
    [HttpGet("api/puestos")]
    [Authorize(Policy = Permisos.EmpleadosVer)]
    public async Task<IEnumerable<PuestoDto>> Puestos([FromQuery] int? departamentoId, [FromQuery] bool soloActivos = false) =>
        await db.Puestos.AsNoTracking()
            .Where(p => (departamentoId == null || p.DepartamentoId == departamentoId) && (!soloActivos || p.Activo))
            .OrderBy(p => p.Departamento.Nombre).ThenBy(p => p.Nombre)
            .Select(p => new PuestoDto(p.Id, p.Nombre, p.Descripcion, p.DepartamentoId, p.Departamento.Nombre, p.SalarioMinimo,
                p.SalarioMaximo, p.Activo, db.Empleados.Count(e => e.PuestoId == p.Id && e.Estado == EstadoLaboral.Activo)))
            .ToListAsync();

    [HttpPost("api/puestos")]
    [Authorize(Policy = Permisos.CatalogosGestionar)]
    public async Task<ActionResult<PuestoDto>> CrearPuesto(PuestoGuardarDto dto)
    {
        var nombre = dto.Nombre.Trim();
        if (!await db.Departamentos.AnyAsync(d => d.Id == dto.DepartamentoId)) throw new ReglaNegocioException("El departamento no existe.");
        if (await db.Puestos.AnyAsync(p => p.DepartamentoId == dto.DepartamentoId && p.Nombre == nombre))
            throw new ConflictoException("Ya existe un puesto con ese nombre en el departamento.");
        var p = new Puesto { Nombre = nombre, Descripcion = dto.Descripcion?.Trim(), DepartamentoId = dto.DepartamentoId,
            SalarioMinimo = dto.SalarioMinimo, SalarioMaximo = dto.SalarioMaximo, Activo = dto.Activo };
        db.Puestos.Add(p);
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("CREAR", "Puesto", p.Id, p.Nombre);
        return StatusCode(201, (await Puestos(null)).First(x => x.Id == p.Id));
    }

    [HttpPut("api/puestos/{id:int}")]
    [Authorize(Policy = Permisos.CatalogosGestionar)]
    public async Task<PuestoDto> EditarPuesto(int id, PuestoGuardarDto dto)
    {
        var p = await db.Puestos.FindAsync(id) ?? throw new NoEncontradoException("Puesto no encontrado.");
        var nombre = dto.Nombre.Trim();
        if (!await db.Departamentos.AnyAsync(d => d.Id == dto.DepartamentoId)) throw new ReglaNegocioException("El departamento no existe.");
        if (await db.Puestos.AnyAsync(x => x.DepartamentoId == dto.DepartamentoId && x.Nombre == nombre && x.Id != id))
            throw new ConflictoException("Ya existe un puesto con ese nombre en el departamento.");
        if (!dto.Activo && p.Activo && await db.Empleados.AnyAsync(e => e.PuestoId == id && e.Estado == EstadoLaboral.Activo))
            throw new ReglaNegocioException("No se puede desactivar un puesto ocupado por empleados activos.");
        p.Nombre = nombre; p.Descripcion = dto.Descripcion?.Trim(); p.DepartamentoId = dto.DepartamentoId;
        p.SalarioMinimo = dto.SalarioMinimo; p.SalarioMaximo = dto.SalarioMaximo; p.Activo = dto.Activo;
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ACTUALIZAR", "Puesto", p.Id, p.Nombre);
        return (await Puestos(null)).First(x => x.Id == id);
    }

    // ---------- Notificaciones del usuario ----------
    [HttpGet("api/notificaciones")]
    public async Task<IEnumerable<NotificacionDto>> Notificaciones([FromQuery] bool soloNoLeidas = false, [FromQuery] int max = 50)
    {
        var uid = User.UsuarioId();
        return await db.Notificaciones.AsNoTracking()
            .Where(n => n.UsuarioId == uid && (!soloNoLeidas || !n.Leida))
            .OrderByDescending(n => n.Fecha).Take(Math.Clamp(max, 1, 200))
            .Select(n => new NotificacionDto(n.Id, n.Titulo, n.Mensaje, n.Tipo, n.Leida, n.Fecha, n.Enlace)).ToListAsync();
    }

    [HttpPost("api/notificaciones/{id:int}/leer")]
    public async Task<IActionResult> MarcarLeida(int id)
    {
        var uid = User.UsuarioId();
        var n = await db.Notificaciones.FirstOrDefaultAsync(x => x.Id == id && x.UsuarioId == uid)
                ?? throw new NoEncontradoException("Notificación no encontrada.");
        n.Leida = true;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("api/notificaciones/leer-todas")]
    public async Task<IActionResult> MarcarTodasLeidas()
    {
        var uid = User.UsuarioId();
        var pendientes = await db.Notificaciones.Where(n => n.UsuarioId == uid && !n.Leida).ToListAsync();
        pendientes.ForEach(n => n.Leida = true);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---------- Auditoría ----------
    [HttpGet("api/auditoria")]
    [Authorize(Policy = Permisos.AuditoriaVer)]
    public async Task<PaginaResultado<AuditoriaDto>> Auditoria([FromQuery] string? busqueda, [FromQuery] int pagina = 1, [FromQuery] int tamano = 50)
    {
        pagina = Math.Max(1, pagina); tamano = Math.Clamp(tamano, 1, 200);
        var q = db.HistorialAuditoria.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(busqueda))
        {
            var t = busqueda.Trim().ToLower();
            q = q.Where(a => a.Accion.ToLower().Contains(t) || a.Entidad.ToLower().Contains(t) || a.UsuarioEmail.ToLower().Contains(t));
        }
        var total = await q.CountAsync();
        var items = await q.OrderByDescending(a => a.Fecha).Skip((pagina - 1) * tamano).Take(tamano)
            .Select(a => new AuditoriaDto(a.Id, a.UsuarioEmail, a.Accion, a.Entidad, a.EntidadId, a.Detalle, a.Fecha)).ToListAsync();
        return new PaginaResultado<AuditoriaDto>(items, total, pagina, tamano);
    }
}
