using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RHManager.Api.Common;
using RHManager.Api.Domain;
using RHManager.Api.Services;

namespace RHManager.Api.Controllers;

[ApiController]
[Route("api/reportes")]
[Authorize(Policy = Permisos.ReportesGenerar)]
public class ReportesController(ReportesService servicio, AuditoriaService auditoria) : ControllerBase
{
    /// <param name="tipo">empleados | movimientos | contratos</param>
    /// <param name="formato">json (predeterminado) | csv | xlsx | pdf</param>
    [HttpGet("{tipo}")]
    public async Task<IActionResult> Generar(string tipo, [FromQuery] string formato = "json", [FromQuery] DateOnly? desde = null,
        [FromQuery] DateOnly? hasta = null, [FromQuery] int? departamentoId = null, [FromQuery] EstadoLaboral? estado = null,
        [FromQuery] TipoContrato? tipoContrato = null)
    {
        if (desde is not null && hasta is not null && hasta < desde)
            throw new ReglaNegocioException("La fecha final del periodo no puede ser anterior a la inicial.");

        var tabla = await servicio.GenerarAsync(tipo, new ReporteFiltro(desde, hasta, departamentoId, estado, tipoContrato));
        var baseNombre = $"reporte_{tipo.ToLowerInvariant()}_{DateTime.Now:yyyyMMdd_HHmm}";
        await auditoria.RegistrarAsync("GENERAR_REPORTE", "Reporte", tipo, $"formato={formato}; filas={tabla.Filas.Count}");

        return formato.ToLowerInvariant() switch
        {
            "json" => Ok(new { tabla.Titulo, tabla.Subtitulo, tabla.Columnas, tabla.Filas, Total = tabla.Filas.Count }),
            "csv" => File(ReportesService.ACsv(tabla), "text/csv; charset=utf-8", baseNombre + ".csv"),
            "xlsx" => File(ReportesService.AXlsx(tabla), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", baseNombre + ".xlsx"),
            "pdf" => File(ReportesService.APdf(tabla), "application/pdf", baseNombre + ".pdf"),
            _ => throw new ReglaNegocioException("Formato no válido. Use json, csv, xlsx o pdf."),
        };
    }
}
