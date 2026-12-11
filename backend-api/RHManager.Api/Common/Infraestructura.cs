using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using RHManager.Api.Domain;

namespace RHManager.Api.Common;

// ---------- Excepciones de negocio (se convierten en respuestas HTTP uniformes) ----------
public class NoEncontradoException(string mensaje) : Exception(mensaje);
public class ConflictoException(string mensaje) : Exception(mensaje);
public class ReglaNegocioException(string mensaje) : Exception(mensaje);
public class ProhibidoException(string mensaje = "No tiene permiso para realizar esta acción.") : Exception(mensaje);

/// <summary>Manejo centralizado de errores: toda falla devuelve ProblemDetails en español.</summary>
public class ManejoErroresMiddleware(RequestDelegate next, ILogger<ManejoErroresMiddleware> logger, IHostEnvironment env)
{
    public async Task InvokeAsync(HttpContext ctx)
    {
        try { await next(ctx); }
        catch (Exception ex)
        {
            var (status, titulo) = ex switch
            {
                NoEncontradoException => (404, "Recurso no encontrado"),
                ConflictoException => (409, "Conflicto con los datos existentes"),
                ReglaNegocioException => (400, "Solicitud no válida"),
                ProhibidoException => (403, "Acceso denegado"),
                BadHttpRequestException => (400, "Solicitud mal formada"),
                _ => (500, "Error interno del servidor"),
            };

            if (status == 500) logger.LogError(ex, "Error no controlado en {Metodo} {Ruta}", ctx.Request.Method, ctx.Request.Path);

            if (ctx.Response.HasStarted) throw;
            ctx.Response.Clear();
            ctx.Response.StatusCode = status;
            ctx.Response.ContentType = "application/problem+json";
            var detalle = status == 500
                ? (env.IsDevelopment() ? ex.Message : "Ocurrió un error inesperado. Intente nuevamente más tarde.")
                : ex.Message;
            var problema = new ProblemDetails { Status = status, Title = titulo, Detail = detalle, Instance = ctx.Request.Path };
            await ctx.Response.WriteAsync(JsonSerializer.Serialize(problema, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
        }
    }
}

public static class ProblemaHttp
{
    public static async Task EscribirAsync(HttpContext ctx, int status, string titulo, string detalle)
    {
        ctx.Response.StatusCode = status;
        ctx.Response.ContentType = "application/problem+json";
        var p = new ProblemDetails { Status = status, Title = titulo, Detail = detalle, Instance = ctx.Request.Path };
        await ctx.Response.WriteAsync(JsonSerializer.Serialize(p, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    }
}

public static class ClaimsExtensions
{
    public static int UsuarioId(this ClaimsPrincipal u) =>
        int.TryParse(u.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    public static int? EmpleadoId(this ClaimsPrincipal u) =>
        int.TryParse(u.FindFirstValue("empleadoId"), out var id) ? id : null;

    public static bool TienePermiso(this ClaimsPrincipal u, string permiso) =>
        u.HasClaim("permiso", permiso);

    public static bool EsPersonalRh(this ClaimsPrincipal u) =>
        u.IsInRole(Roles.Administrador) || u.IsInRole(Roles.RecursosHumanos);
}

public record PaginaResultado<T>(IReadOnlyList<T> Elementos, int Total, int Pagina, int TamanoPagina);

/// <summary>Etiquetas en español para los enumerados (UI, reportes y PDF).</summary>
public static class Etiquetas
{
    public static string De(TipoContrato t) => t switch
    {
        TipoContrato.Indeterminado => "Tiempo indeterminado",
        TipoContrato.TiempoDeterminado => "Tiempo determinado",
        TipoContrato.ObraDeterminada => "Obra determinada",
        TipoContrato.PeriodoDePrueba => "Periodo de prueba",
        TipoContrato.Capacitacion => "Capacitación inicial",
        TipoContrato.Honorarios => "Honorarios profesionales",
        _ => t.ToString(),
    };

    public static string De(TipoDocumento t) => t switch
    {
        TipoDocumento.IdentificacionOficial => "Identificación oficial",
        TipoDocumento.Curp => "CURP",
        TipoDocumento.Rfc => "RFC",
        TipoDocumento.NumeroSeguroSocial => "Número de Seguro Social",
        TipoDocumento.ComprobanteDomicilio => "Comprobante de domicilio",
        TipoDocumento.ActaNacimiento => "Acta de nacimiento",
        TipoDocumento.ComprobanteEstudios => "Comprobante de estudios",
        TipoDocumento.ContratoLaboral => "Contrato laboral",
        TipoDocumento.Adicional => "Documento adicional",
        _ => t.ToString(),
    };

    public static string De(EstadoValidacion e) => e switch
    {
        EstadoValidacion.Pendiente => "Pendiente",
        EstadoValidacion.Validado => "Validado",
        EstadoValidacion.Rechazado => "Rechazado",
        _ => e.ToString(),
    };

    public static string De(EstadoLaboral e) => e == EstadoLaboral.Activo ? "Activo" : "Inactivo";
    public static string De(TipoMovimiento t) => t == TipoMovimiento.Alta ? "Alta" : "Baja";

    /// <summary>Documentos obligatorios para considerar completo un expediente.</summary>
    public static readonly TipoDocumento[] DocumentosRequeridos =
    [
        TipoDocumento.IdentificacionOficial, TipoDocumento.Curp, TipoDocumento.Rfc,
        TipoDocumento.NumeroSeguroSocial, TipoDocumento.ComprobanteDomicilio, TipoDocumento.ActaNacimiento,
    ];
}
