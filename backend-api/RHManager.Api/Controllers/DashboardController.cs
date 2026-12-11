using System.Globalization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Domain;

namespace RHManager.Api.Controllers;

public record ConteoDto(string Etiqueta, int Total);
public record SerieMensualDto(string Mes, int Altas, int Bajas);

public record DashboardDto(
    int EmpleadosActivos, int EmpleadosInactivos, int NuevasContratacionesMes, int BajasMes,
    IReadOnlyList<ConteoDto> PorDepartamento, IReadOnlyList<ConteoDto> PorTipoContrato,
    IReadOnlyList<SerieMensualDto> AltasBajasSeisMeses, IReadOnlyList<Dtos.ContratoDto> ContratosPorVencer,
    int TotalDocumentacionPendiente, IReadOnlyList<PendienteDocumentacionDto> DocumentacionPendiente,
    int NotificacionesNoLeidas);

[ApiController]
[Route("api/dashboard")]
[Authorize(Policy = Permisos.DashboardVer)]
public class DashboardController(AppDbContext db) : ControllerBase
{
    private static readonly CultureInfo Mx = new("es-MX");

    /// <summary>Todos los indicadores se calculan en cada consulta directamente desde la base de datos.</summary>
    [HttpGet]
    public async Task<DashboardDto> Obtener()
    {
        var hoy = DateOnly.FromDateTime(DateTime.Today);
        var inicioMes = new DateOnly(hoy.Year, hoy.Month, 1);
        var inicioSerie = inicioMes.AddMonths(-5);

        var activos = await db.Empleados.CountAsync(e => e.Estado == EstadoLaboral.Activo);
        var inactivos = await db.Empleados.CountAsync(e => e.Estado == EstadoLaboral.Inactivo);
        var altasMes = await db.MovimientosLaborales.CountAsync(m => m.Tipo == TipoMovimiento.Alta && m.Fecha >= inicioMes && m.Fecha < inicioMes.AddMonths(1));
        var bajasMes = await db.MovimientosLaborales.CountAsync(m => m.Tipo == TipoMovimiento.Baja && m.Fecha >= inicioMes && m.Fecha < inicioMes.AddMonths(1));

        var porDepto = await db.Empleados.Where(e => e.Estado == EstadoLaboral.Activo)
            .GroupBy(e => e.Departamento.Nombre).Select(g => new { g.Key, Total = g.Count() }).ToListAsync();
        var porTipo = await db.Empleados.Where(e => e.Estado == EstadoLaboral.Activo)
            .GroupBy(e => e.TipoContrato).Select(g => new { g.Key, Total = g.Count() }).ToListAsync();

        var movs = await db.MovimientosLaborales.Where(m => m.Fecha >= inicioSerie)
            .Select(m => new { m.Tipo, m.Fecha }).ToListAsync();
        var serie = Enumerable.Range(0, 6).Select(i =>
        {
            var mes = inicioSerie.AddMonths(i);
            var etiqueta = mes.ToDateTime(TimeOnly.MinValue).ToString("MMM yyyy", Mx);
            return new SerieMensualDto(etiqueta,
                movs.Count(m => m.Tipo == TipoMovimiento.Alta && m.Fecha.Year == mes.Year && m.Fecha.Month == mes.Month),
                movs.Count(m => m.Tipo == TipoMovimiento.Baja && m.Fecha.Year == mes.Year && m.Fecha.Month == mes.Month));
        }).ToList();

        var porVencer = await ContratosController.PorVencerAsync(db);
        var pendientes = await DocumentosController.CalcularPendientesAsync(db);
        var uid = User.UsuarioId();
        var noLeidas = await db.Notificaciones.CountAsync(n => n.UsuarioId == uid && !n.Leida);

        return new DashboardDto(activos, inactivos, altasMes, bajasMes,
            porDepto.OrderByDescending(x => x.Total).Select(x => new ConteoDto(x.Key, x.Total)).ToList(),
            porTipo.OrderByDescending(x => x.Total).Select(x => new ConteoDto(Etiquetas.De(x.Key), x.Total)).ToList(),
            serie, porVencer.Take(10).ToList(), pendientes.Count, pendientes.Take(10).ToList(), noLeidas);
    }
}
