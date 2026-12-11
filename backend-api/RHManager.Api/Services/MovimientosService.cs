using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace RHManager.Api.Services;

/// <summary>Reglas de altas y bajas. Los movimientos nunca se borran: forman el historial laboral.</summary>
public class MovimientosService(AppDbContext db, IHttpContextAccessor http, AuditoriaService auditoria, NotificacionService notif)
{
    private int? UsuarioActual => http.HttpContext?.User is { Identity.IsAuthenticated: true } u ? u.UsuarioId() : null;

    public MovimientoLaboral NuevaAlta(Empleado e, DateOnly fecha, string? obs) => new()
    {
        Empleado = e, Tipo = TipoMovimiento.Alta, Fecha = fecha, DepartamentoId = e.DepartamentoId, PuestoId = e.PuestoId,
        TipoContrato = e.TipoContrato, Salario = e.Salario, Observaciones = obs, RegistradoPorId = UsuarioActual,
    };

    public async Task ValidarPuestoAsync(int departamentoId, int puestoId)
    {
        var depto = await db.Departamentos.FindAsync(departamentoId) ?? throw new ReglaNegocioException("El departamento seleccionado no existe.");
        if (!depto.Activo) throw new ReglaNegocioException("El departamento seleccionado está desactivado.");
        var puesto = await db.Puestos.FindAsync(puestoId) ?? throw new ReglaNegocioException("El puesto seleccionado no existe.");
        if (puesto.DepartamentoId != departamentoId) throw new ReglaNegocioException("El puesto no pertenece al departamento seleccionado.");
        if (!puesto.Activo) throw new ReglaNegocioException("El puesto seleccionado está desactivado.");
    }

    public async Task<MovimientoLaboral> RegistrarBajaAsync(Empleado e, DateOnly fecha, string motivo, string? obs)
    {
        if (e.Estado == EstadoLaboral.Inactivo) throw new ConflictoException("El empleado ya se encuentra inactivo.");
        if (fecha < e.FechaIngreso) throw new ReglaNegocioException("La fecha de baja no puede ser anterior a la fecha de ingreso.");
        if (fecha > DateOnly.FromDateTime(DateTime.Today).AddMonths(1)) throw new ReglaNegocioException("La fecha de baja no puede ser mayor a un mes a futuro.");

        e.Estado = EstadoLaboral.Inactivo;
        e.FechaBaja = fecha;
        e.ActualizadoEn = DateTime.UtcNow;
        var mov = new MovimientoLaboral
        {
            EmpleadoId = e.Id, Tipo = TipoMovimiento.Baja, Fecha = fecha, DepartamentoId = e.DepartamentoId, PuestoId = e.PuestoId,
            TipoContrato = e.TipoContrato, Salario = e.Salario, Motivo = motivo, Observaciones = obs, RegistradoPorId = UsuarioActual,
        };
        db.MovimientosLaborales.Add(mov);

        // La cuenta de acceso del empleado se desactiva junto con la baja.
        var cuenta = await db.Usuarios.FirstOrDefaultAsync(u => u.EmpleadoId == e.Id);
        if (cuenta is not null) cuenta.Activo = false;

        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("BAJA", "Empleado", e.Id, $"{e.NumeroEmpleado} - motivo: {motivo}");
        await notif.NotificarPersonalRhAsync("Baja de personal", $"Se registró la baja de {e.NombreCompleto} ({e.NumeroEmpleado}).", "advertencia", $"/empleados/{e.Id}");
        return mov;
    }

    public async Task<MovimientoLaboral> RegistrarReingresoAsync(Empleado e, DateOnly fecha, int departamentoId, int puestoId,
        TipoContrato tipo, decimal salario, string? obs)
    {
        if (e.Estado == EstadoLaboral.Activo) throw new ConflictoException("El empleado ya se encuentra activo. Solo se puede dar de alta a empleados inactivos.");
        await ValidarPuestoAsync(departamentoId, puestoId);

        e.Estado = EstadoLaboral.Activo;
        e.FechaBaja = null;
        e.DepartamentoId = departamentoId;
        e.PuestoId = puestoId;
        e.TipoContrato = tipo;
        e.Salario = salario;
        e.ActualizadoEn = DateTime.UtcNow;
        var mov = new MovimientoLaboral
        {
            EmpleadoId = e.Id, Tipo = TipoMovimiento.Alta, Fecha = fecha, DepartamentoId = departamentoId, PuestoId = puestoId,
            TipoContrato = tipo, Salario = salario, Motivo = "Reingreso", Observaciones = obs, RegistradoPorId = UsuarioActual,
        };
        db.MovimientosLaborales.Add(mov);

        var cuenta = await db.Usuarios.FirstOrDefaultAsync(u => u.EmpleadoId == e.Id);
        if (cuenta is not null) cuenta.Activo = true;

        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ALTA", "Empleado", e.Id, $"{e.NumeroEmpleado} - reingreso");
        await notif.NotificarPersonalRhAsync("Alta de personal", $"{e.NombreCompleto} ({e.NumeroEmpleado}) fue dado de alta nuevamente.", "exito", $"/empleados/{e.Id}");
        return mov;
    }
}
