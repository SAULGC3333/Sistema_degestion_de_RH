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
[Route("api/empleados")]
[Authorize]
public class EmpleadosController(AppDbContext db, MovimientosService movimientos, AuditoriaService auditoria, NotificacionService notif) : ControllerBase
{
    public static EmpleadoListaDto ALista(Empleado e) => new(e.Id, e.NumeroEmpleado, e.NombreCompleto, e.Correo, e.Telefono,
        e.DepartamentoId, e.Departamento.Nombre, e.PuestoId, e.Puesto.Nombre, e.TipoContrato, Etiquetas.De(e.TipoContrato),
        e.Estado, e.FechaIngreso);

    private async Task<EmpleadoDetalleDto> ADetalleAsync(Empleado e)
    {
        var responsable = await db.Departamentos.AnyAsync(d => d.ResponsableId == e.Id);
        var expId = await db.Expedientes.Where(x => x.EmpleadoId == e.Id).Select(x => (int?)x.Id).FirstOrDefaultAsync();
        return new(e.Id, e.NumeroEmpleado, e.Nombres, e.ApellidoPaterno, e.ApellidoMaterno, e.NombreCompleto, e.Curp, e.Rfc, e.Nss,
            e.FechaNacimiento, e.Telefono, e.Correo, e.Domicilio, e.FechaIngreso, e.FechaBaja, e.DepartamentoId, e.Departamento.Nombre,
            e.PuestoId, e.Puesto.Nombre, e.TipoContrato, Etiquetas.De(e.TipoContrato), e.Salario, e.Estado,
            e.ContactoEmergenciaNombre, e.ContactoEmergenciaTelefono, e.ContactoEmergenciaParentesco, responsable, expId);
    }

    private IQueryable<Empleado> ConRelaciones() => db.Empleados.Include(e => e.Departamento).Include(e => e.Puesto);

    [HttpGet]
    [Authorize(Policy = Permisos.EmpleadosVer)]
    public async Task<PaginaResultado<EmpleadoListaDto>> Listar(
        [FromQuery] string? busqueda, [FromQuery] int? departamentoId, [FromQuery] int? puestoId,
        [FromQuery] EstadoLaboral? estado, [FromQuery] int pagina = 1, [FromQuery] int tamano = 20)
    {
        pagina = Math.Max(1, pagina);
        tamano = Math.Clamp(tamano, 1, 200);
        var q = ConRelaciones().AsNoTracking();

        if (!string.IsNullOrWhiteSpace(busqueda))
        {
            var t = busqueda.Trim().ToLower();
            q = q.Where(e => (e.Nombres + " " + e.ApellidoPaterno + " " + (e.ApellidoMaterno ?? "")).ToLower().Contains(t)
                             || e.NumeroEmpleado.ToLower().Contains(t) || e.Curp.ToLower().Contains(t));
        }
        if (departamentoId is not null) q = q.Where(e => e.DepartamentoId == departamentoId);
        if (puestoId is not null) q = q.Where(e => e.PuestoId == puestoId);
        if (estado is not null) q = q.Where(e => e.Estado == estado);

        var total = await q.CountAsync();
        var items = await q.OrderBy(e => e.ApellidoPaterno).ThenBy(e => e.Nombres)
            .Skip((pagina - 1) * tamano).Take(tamano).ToListAsync();
        return new PaginaResultado<EmpleadoListaDto>(items.Select(ALista).ToList(), total, pagina, tamano);
    }

    [HttpGet("mi-perfil")]
    public async Task<EmpleadoDetalleDto> MiPerfil()
    {
        var id = User.EmpleadoId() ?? throw new NoEncontradoException("Su usuario no está vinculado a un empleado.");
        var e = await ConRelaciones().AsNoTracking().FirstOrDefaultAsync(x => x.Id == id) ?? throw new NoEncontradoException("Empleado no encontrado.");
        return await ADetalleAsync(e);
    }

    [HttpGet("{id:int}")]
    public async Task<EmpleadoDetalleDto> Obtener(int id)
    {
        // Un empleado solo puede consultar su propio registro.
        if (!User.TienePermiso(Permisos.EmpleadosVer) && User.EmpleadoId() != id)
            throw new ProhibidoException("Solo puede consultar su propia información.");
        var e = await ConRelaciones().AsNoTracking().FirstOrDefaultAsync(x => x.Id == id) ?? throw new NoEncontradoException("Empleado no encontrado.");
        return await ADetalleAsync(e);
    }

    [HttpPost]
    [Authorize(Policy = Permisos.EmpleadosGestionar)]
    public async Task<ActionResult<EmpleadoDetalleDto>> Crear(EmpleadoGuardarDto dto)
    {
        await movimientos.ValidarPuestoAsync(dto.DepartamentoId, dto.PuestoId);
        var e = new Empleado();
        dto.NumeroEmpleado = string.IsNullOrWhiteSpace(dto.NumeroEmpleado) ? await SiguienteNumeroAsync() : dto.NumeroEmpleado.Trim().ToUpperInvariant();
        await ValidarDuplicadosAsync(dto, null);
        Aplicar(e, dto);
        e.Estado = EstadoLaboral.Activo;
        e.Expediente = new Expediente();
        db.Empleados.Add(e);
        db.MovimientosLaborales.Add(movimientos.NuevaAlta(e, e.FechaIngreso, "Alta inicial al registrar al empleado"));
        await db.SaveChangesAsync();

        await auditoria.RegistrarAsync("CREAR", "Empleado", e.Id, $"{e.NumeroEmpleado} {e.NombreCompleto}");
        await notif.NotificarPersonalRhAsync("Nuevo empleado registrado", $"{e.NombreCompleto} ({e.NumeroEmpleado}) fue registrado. Recuerde completar su expediente.", "exito", $"/empleados/{e.Id}");

        await db.Entry(e).Reference(x => x.Departamento).LoadAsync();
        await db.Entry(e).Reference(x => x.Puesto).LoadAsync();
        return CreatedAtAction(nameof(Obtener), new { id = e.Id }, await ADetalleAsync(e));
    }

    [HttpPut("{id:int}")]
    [Authorize(Policy = Permisos.EmpleadosGestionar)]
    public async Task<EmpleadoDetalleDto> Actualizar(int id, EmpleadoGuardarDto dto)
    {
        var e = await db.Empleados.FindAsync(id) ?? throw new NoEncontradoException("Empleado no encontrado.");
        await movimientos.ValidarPuestoAsync(dto.DepartamentoId, dto.PuestoId);
        dto.NumeroEmpleado = string.IsNullOrWhiteSpace(dto.NumeroEmpleado) ? e.NumeroEmpleado : dto.NumeroEmpleado.Trim().ToUpperInvariant();
        await ValidarDuplicadosAsync(dto, id);
        Aplicar(e, dto);
        e.ActualizadoEn = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ACTUALIZAR", "Empleado", e.Id, $"{e.NumeroEmpleado} {e.NombreCompleto}");

        await db.Entry(e).Reference(x => x.Departamento).LoadAsync();
        await db.Entry(e).Reference(x => x.Puesto).LoadAsync();
        return await ADetalleAsync(e);
    }

    [HttpPost("{id:int}/desactivar")]
    [Authorize(Policy = Permisos.EmpleadosGestionar)]
    public async Task<IActionResult> Desactivar(int id, BajaDto dto)
    {
        var e = await db.Empleados.FindAsync(id) ?? throw new NoEncontradoException("Empleado no encontrado.");
        await movimientos.RegistrarBajaAsync(e, dto.Fecha ?? DateOnly.FromDateTime(DateTime.Today), dto.Motivo.Trim(), dto.Observaciones);
        return NoContent();
    }

    [HttpPost("{id:int}/reactivar")]
    [Authorize(Policy = Permisos.EmpleadosGestionar)]
    public async Task<IActionResult> Reactivar(int id, ReactivarDto dto)
    {
        var e = await db.Empleados.FindAsync(id) ?? throw new NoEncontradoException("Empleado no encontrado.");
        await movimientos.RegistrarReingresoAsync(e, dto.Fecha ?? DateOnly.FromDateTime(DateTime.Today),
            dto.DepartamentoId ?? e.DepartamentoId, dto.PuestoId ?? e.PuestoId, dto.TipoContrato ?? e.TipoContrato,
            dto.Salario ?? e.Salario, dto.Observaciones);
        return NoContent();
    }

    /// <summary>Solo se permite eliminar registros sin historial. Si hay movimientos, contratos o documentos se debe desactivar.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Administrador)]
    public async Task<IActionResult> Eliminar(int id)
    {
        var e = await db.Empleados.Include(x => x.Expediente).FirstOrDefaultAsync(x => x.Id == id) ?? throw new NoEncontradoException("Empleado no encontrado.");
        var tieneHistorial = await db.MovimientosLaborales.AnyAsync(m => m.EmpleadoId == id)
                             || await db.Contratos.AnyAsync(c => c.EmpleadoId == id)
                             || (e.Expediente is not null && await db.Documentos.AnyAsync(d => d.ExpedienteId == e.Expediente.Id));
        if (tieneHistorial)
            throw new ConflictoException("El empleado tiene movimientos, contratos o documentos asociados y no puede eliminarse. Desactívelo para conservar su historial.");
        if (await db.Usuarios.AnyAsync(u => u.EmpleadoId == id) || await db.Departamentos.AnyAsync(d => d.ResponsableId == id))
            throw new ConflictoException("El empleado está vinculado a un usuario o es responsable de un departamento.");

        if (e.Expediente is not null) db.Expedientes.Remove(e.Expediente);
        db.Empleados.Remove(e);
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ELIMINAR", "Empleado", id, e.NumeroEmpleado);
        return NoContent();
    }

    // ---------- auxiliares ----------
    private async Task<string> SiguienteNumeroAsync()
    {
        var existentes = await db.Empleados.Where(e => e.NumeroEmpleado.StartsWith("EMP-")).Select(e => e.NumeroEmpleado).ToListAsync();
        var max = existentes.Select(n => int.TryParse(n[4..], out var v) ? v : 0).DefaultIfEmpty(0).Max();
        return $"EMP-{max + 1:D4}";
    }

    private async Task ValidarDuplicadosAsync(EmpleadoGuardarDto dto, int? idActual)
    {
        var num = dto.NumeroEmpleado!.Trim().ToUpperInvariant();
        var curp = dto.Curp.Trim().ToUpperInvariant();
        var rfc = dto.Rfc.Trim().ToUpperInvariant();
        var otros = db.Empleados.Where(e => e.Id != idActual);
        if (await otros.AnyAsync(e => e.NumeroEmpleado == num)) throw new ConflictoException($"Ya existe un empleado con el número {num}.");
        if (await otros.AnyAsync(e => e.Curp == curp)) throw new ConflictoException("Ya existe un empleado registrado con esa CURP.");
        if (await otros.AnyAsync(e => e.Rfc == rfc)) throw new ConflictoException("Ya existe un empleado registrado con ese RFC.");
    }

    private static void Aplicar(Empleado e, EmpleadoGuardarDto d)
    {
        e.NumeroEmpleado = d.NumeroEmpleado!.Trim().ToUpperInvariant();
        e.Nombres = d.Nombres.Trim();
        e.ApellidoPaterno = d.ApellidoPaterno.Trim();
        e.ApellidoMaterno = string.IsNullOrWhiteSpace(d.ApellidoMaterno) ? null : d.ApellidoMaterno.Trim();
        e.Curp = d.Curp.Trim().ToUpperInvariant();
        e.Rfc = d.Rfc.Trim().ToUpperInvariant();
        e.Nss = d.Nss.Trim();
        e.FechaNacimiento = d.FechaNacimiento!.Value;
        e.Telefono = d.Telefono.Trim();
        e.Correo = d.Correo.Trim().ToLowerInvariant();
        e.Domicilio = d.Domicilio.Trim();
        e.FechaIngreso = d.FechaIngreso!.Value;
        e.DepartamentoId = d.DepartamentoId;
        e.PuestoId = d.PuestoId;
        e.TipoContrato = d.TipoContrato!.Value;
        e.Salario = d.Salario;
        e.ContactoEmergenciaNombre = d.ContactoEmergenciaNombre.Trim();
        e.ContactoEmergenciaTelefono = d.ContactoEmergenciaTelefono.Trim();
        e.ContactoEmergenciaParentesco = string.IsNullOrWhiteSpace(d.ContactoEmergenciaParentesco) ? null : d.ContactoEmergenciaParentesco.Trim();
    }
}
