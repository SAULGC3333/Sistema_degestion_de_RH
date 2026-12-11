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
[Route("api/movimientos")]
[Authorize(Policy = Permisos.MovimientosGestionar)]
public class MovimientosController(AppDbContext db, MovimientosService servicio) : ControllerBase
{
    public static MovimientoDto ADto(MovimientoLaboral m) => new(m.Id, m.EmpleadoId, m.Empleado.NumeroEmpleado, m.Empleado.NombreCompleto,
        m.Tipo, Etiquetas.De(m.Tipo), m.Fecha, m.Departamento?.Nombre, m.Puesto?.Nombre,
        m.TipoContrato is { } t ? Etiquetas.De(t) : null, m.Salario, m.Motivo, m.Observaciones, m.RegistradoPor?.NombreCompleto);

    [HttpGet]
    public async Task<PaginaResultado<MovimientoDto>> Listar([FromQuery] TipoMovimiento? tipo, [FromQuery] int? empleadoId,
        [FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta, [FromQuery] string? busqueda,
        [FromQuery] int pagina = 1, [FromQuery] int tamano = 20)
    {
        pagina = Math.Max(1, pagina); tamano = Math.Clamp(tamano, 1, 200);
        var q = db.MovimientosLaborales.AsNoTracking().AsQueryable();
        if (tipo is not null) q = q.Where(m => m.Tipo == tipo);
        if (empleadoId is not null) q = q.Where(m => m.EmpleadoId == empleadoId);
        if (desde is not null) q = q.Where(m => m.Fecha >= desde);
        if (hasta is not null) q = q.Where(m => m.Fecha <= hasta);
        if (!string.IsNullOrWhiteSpace(busqueda))
        {
            var t = busqueda.Trim().ToLower();
            q = q.Where(m => m.Empleado.NumeroEmpleado.ToLower().Contains(t)
                             || (m.Empleado.Nombres + " " + m.Empleado.ApellidoPaterno).ToLower().Contains(t));
        }
        var total = await q.CountAsync();
        var items = await q.Include(m => m.Empleado).Include(m => m.Departamento).Include(m => m.Puesto).Include(m => m.RegistradoPor)
            .OrderByDescending(m => m.Fecha).ThenByDescending(m => m.Id).Skip((pagina - 1) * tamano).Take(tamano).ToListAsync();
        return new PaginaResultado<MovimientoDto>(items.Select(ADto).ToList(), total, pagina, tamano);
    }

    /// <summary>Historial laboral completo de un empleado.</summary>
    [HttpGet("empleado/{empleadoId:int}")]
    public async Task<List<MovimientoDto>> Historial(int empleadoId)
    {
        var items = await db.MovimientosLaborales.AsNoTracking().Where(m => m.EmpleadoId == empleadoId)
            .Include(m => m.Empleado).Include(m => m.Departamento).Include(m => m.Puesto).Include(m => m.RegistradoPor)
            .OrderByDescending(m => m.Fecha).ThenByDescending(m => m.Id).ToListAsync();
        return items.Select(ADto).ToList();
    }

    /// <summary>Alta de personal por reingreso de un empleado inactivo. Los empleados nuevos se dan de alta al registrarlos.</summary>
    [HttpPost("altas")]
    public async Task<ActionResult<MovimientoDto>> Alta(AltaDto dto)
    {
        var e = await db.Empleados.FindAsync(dto.EmpleadoId) ?? throw new NoEncontradoException("Empleado no encontrado.");
        var m = await servicio.RegistrarReingresoAsync(e, dto.Fecha!.Value, dto.DepartamentoId, dto.PuestoId, dto.TipoContrato!.Value, dto.Salario, dto.Observaciones);
        return StatusCode(201, await Cargar(m.Id));
    }

    [HttpPost("bajas")]
    public async Task<ActionResult<MovimientoDto>> Baja(BajaMovimientoDto dto)
    {
        var e = await db.Empleados.FindAsync(dto.EmpleadoId) ?? throw new NoEncontradoException("Empleado no encontrado.");
        var m = await servicio.RegistrarBajaAsync(e, dto.Fecha!.Value, dto.Motivo.Trim(), dto.Observaciones);
        return StatusCode(201, await Cargar(m.Id));
    }

    private async Task<MovimientoDto> Cargar(int id) => ADto(await db.MovimientosLaborales.AsNoTracking()
        .Include(m => m.Empleado).Include(m => m.Departamento).Include(m => m.Puesto).Include(m => m.RegistradoPor).FirstAsync(m => m.Id == id));
}
