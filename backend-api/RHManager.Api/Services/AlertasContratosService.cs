using Microsoft.EntityFrameworkCore;
using RHManager.Api.Controllers;
using RHManager.Api.Data;
using RHManager.Api.Domain;

namespace RHManager.Api.Services;

/// <summary>Tarea en segundo plano que genera alertas de contratos próximos a vencer para el personal de RH.</summary>
public class AlertasContratosService(IServiceScopeFactory scopes, IConfiguration config, ILogger<AlertasContratosService> log) : BackgroundService
{
    public const string TituloAlerta = "Contrato por vencer";

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if (!config.GetValue("Alertas:Habilitadas", true)) return;
        try { await Task.Delay(TimeSpan.FromSeconds(8), ct); } catch (OperationCanceledException) { return; }
        while (!ct.IsCancellationRequested)
        {
            try { await GenerarAsync(scopes, ct); }
            catch (Exception ex) when (ex is not OperationCanceledException) { log.LogError(ex, "Error al generar alertas de contratos"); }
            try { await Task.Delay(TimeSpan.FromHours(6), ct); } catch (OperationCanceledException) { return; }
        }
    }

    public static async Task<int> GenerarAsync(IServiceScopeFactory scopes, CancellationToken ct = default)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var porVencer = await ContratosController.PorVencerAsync(db);
        if (porVencer.Count == 0) return 0;

        var destinatarios = await db.Usuarios
            .Where(u => u.Activo && (u.Rol.Nombre == Roles.Administrador || u.Rol.Nombre == Roles.RecursosHumanos))
            .Select(u => u.Id).ToListAsync(ct);
        var desde = DateTime.UtcNow.AddDays(-7);
        var nuevas = 0;
        foreach (var c in porVencer)
        {
            var enlace = $"/contratos/{c.Id}";
            foreach (var uid in destinatarios)
            {
                if (await db.Notificaciones.AnyAsync(n => n.UsuarioId == uid && n.Enlace == enlace && n.Titulo == TituloAlerta && n.Fecha > desde, ct)) continue;
                db.Notificaciones.Add(new Notificacion
                {
                    UsuarioId = uid, Titulo = TituloAlerta, Tipo = "advertencia", Enlace = enlace,
                    Mensaje = $"El contrato {c.Folio} de {c.Empleado} vence el {c.FechaVencimiento:dd/MM/yyyy} (en {c.DiasParaVencer} día(s)).",
                });
                nuevas++;
            }
        }
        await db.SaveChangesAsync(ct);
        return nuevas;
    }
}
