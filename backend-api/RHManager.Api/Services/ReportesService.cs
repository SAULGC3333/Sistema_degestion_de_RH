using System.Globalization;
using System.Text;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using RHManager.Api.Common;
using RHManager.Api.Controllers;
using RHManager.Api.Data;
using RHManager.Api.Domain;

namespace RHManager.Api.Services;

public record ReporteFiltro(DateOnly? Desde, DateOnly? Hasta, int? DepartamentoId, EstadoLaboral? Estado, TipoContrato? TipoContrato);

public class TablaReporte
{
    public string Titulo { get; set; } = "";
    public string Subtitulo { get; set; } = "";
    public string[] Columnas { get; set; } = [];
    public List<string[]> Filas { get; set; } = [];
}

public class ReportesService(AppDbContext db)
{
    private static readonly CultureInfo Mx = new("es-MX");
    private static string Fecha(DateOnly f) => f.ToString("dd/MM/yyyy", Mx);
    private static string Dinero(decimal d) => d.ToString("C2", Mx);

    public static readonly string[] Tipos = ["empleados", "movimientos", "contratos"];

    public async Task<TablaReporte> GenerarAsync(string tipo, ReporteFiltro f)
    {
        var tabla = tipo.ToLowerInvariant() switch
        {
            "empleados" => await EmpleadosAsync(f),
            "movimientos" => await MovimientosAsync(f),
            "contratos" => await ContratosAsync(f),
            _ => throw new ReglaNegocioException($"Tipo de reporte no válido. Opciones: {string.Join(", ", Tipos)}."),
        };
        tabla.Subtitulo = await DescribirFiltrosAsync(f);
        return tabla;
    }

    private async Task<string> DescribirFiltrosAsync(ReporteFiltro f)
    {
        var partes = new List<string>();
        if (f.Desde is not null || f.Hasta is not null)
            partes.Add($"Periodo: {(f.Desde is { } d ? Fecha(d) : "inicio")} al {(f.Hasta is { } h ? Fecha(h) : "hoy")}");
        if (f.DepartamentoId is { } id)
            partes.Add("Departamento: " + (await db.Departamentos.Where(x => x.Id == id).Select(x => x.Nombre).FirstOrDefaultAsync() ?? id.ToString()));
        if (f.Estado is { } e) partes.Add("Estado laboral: " + Etiquetas.De(e));
        if (f.TipoContrato is { } t) partes.Add("Tipo de contrato: " + Etiquetas.De(t));
        return partes.Count == 0 ? "Sin filtros" : string.Join(" · ", partes);
    }

    private async Task<TablaReporte> EmpleadosAsync(ReporteFiltro f)
    {
        var q = db.Empleados.AsNoTracking().Include(e => e.Departamento).Include(e => e.Puesto).AsQueryable();
        if (f.Desde is not null) q = q.Where(e => e.FechaIngreso >= f.Desde);
        if (f.Hasta is not null) q = q.Where(e => e.FechaIngreso <= f.Hasta);
        if (f.DepartamentoId is not null) q = q.Where(e => e.DepartamentoId == f.DepartamentoId);
        if (f.Estado is not null) q = q.Where(e => e.Estado == f.Estado);
        if (f.TipoContrato is not null) q = q.Where(e => e.TipoContrato == f.TipoContrato);
        var lista = await q.OrderBy(e => e.NumeroEmpleado).ToListAsync();
        return new TablaReporte
        {
            Titulo = "Reporte de empleados",
            Columnas = ["No. empleado", "Nombre", "Departamento", "Puesto", "Tipo de contrato", "Ingreso", "Salario", "Estado"],
            Filas = lista.Select(e => new[] { e.NumeroEmpleado, e.NombreCompleto, e.Departamento.Nombre, e.Puesto.Nombre,
                Etiquetas.De(e.TipoContrato), Fecha(e.FechaIngreso), Dinero(e.Salario), Etiquetas.De(e.Estado) }).ToList(),
        };
    }

    private async Task<TablaReporte> MovimientosAsync(ReporteFiltro f)
    {
        var q = db.MovimientosLaborales.AsNoTracking().Include(m => m.Empleado).Include(m => m.Departamento).Include(m => m.Puesto)
            .Include(m => m.RegistradoPor).AsQueryable();
        if (f.Desde is not null) q = q.Where(m => m.Fecha >= f.Desde);
        if (f.Hasta is not null) q = q.Where(m => m.Fecha <= f.Hasta);
        if (f.DepartamentoId is not null) q = q.Where(m => m.DepartamentoId == f.DepartamentoId);
        if (f.Estado is not null) q = q.Where(m => m.Empleado.Estado == f.Estado);
        if (f.TipoContrato is not null) q = q.Where(m => m.TipoContrato == f.TipoContrato);
        var lista = await q.OrderByDescending(m => m.Fecha).ThenByDescending(m => m.Id).ToListAsync();
        return new TablaReporte
        {
            Titulo = "Reporte de altas y bajas de personal",
            Columnas = ["Fecha", "Movimiento", "No. empleado", "Empleado", "Departamento", "Puesto", "Contrato", "Motivo", "Registró"],
            Filas = lista.Select(m => new[] { Fecha(m.Fecha), Etiquetas.De(m.Tipo), m.Empleado.NumeroEmpleado, m.Empleado.NombreCompleto,
                m.Departamento?.Nombre ?? "", m.Puesto?.Nombre ?? "", m.TipoContrato is { } t ? Etiquetas.De(t) : "", m.Motivo ?? "",
                m.RegistradoPor?.NombreCompleto ?? "" }).ToList(),
        };
    }

    private async Task<TablaReporte> ContratosAsync(ReporteFiltro f)
    {
        var q = db.Contratos.AsNoTracking().Include(c => c.Empleado).ThenInclude(e => e.Departamento).AsQueryable();
        if (f.Desde is not null) q = q.Where(c => c.FechaInicio >= f.Desde);
        if (f.Hasta is not null) q = q.Where(c => c.FechaInicio <= f.Hasta);
        if (f.DepartamentoId is not null) q = q.Where(c => c.Empleado.DepartamentoId == f.DepartamentoId);
        if (f.Estado is not null) q = q.Where(c => c.Empleado.Estado == f.Estado);
        if (f.TipoContrato is not null) q = q.Where(c => c.Tipo == f.TipoContrato);
        var lista = await q.OrderByDescending(c => c.FechaInicio).ToListAsync();
        var hoy = DateOnly.FromDateTime(DateTime.Today);
        return new TablaReporte
        {
            Titulo = "Reporte de contratos",
            Columnas = ["Folio", "No. empleado", "Empleado", "Departamento", "Tipo", "Inicio", "Vencimiento", "Estado del contrato", "Salario"],
            Filas = lista.Select(c => new[] { c.Folio, c.Empleado.NumeroEmpleado, c.Empleado.NombreCompleto, c.Empleado.Departamento.Nombre,
                Etiquetas.De(c.Tipo), Fecha(c.FechaInicio), c.FechaVencimiento is { } v ? Fecha(v) : "Indefinido",
                ContratosController.CalcularEstado(c, hoy).Estado, Dinero(c.Salario) }).ToList(),
        };
    }

    // ---------- Exportadores ----------
    public static byte[] ACsv(TablaReporte t)
    {
        static string Esc(string s) => s.Contains('"') || s.Contains(',') || s.Contains('\n') ? $"\"{s.Replace("\"", "\"\"")}\"" : s;
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(',', t.Columnas.Select(Esc)));
        foreach (var fila in t.Filas) sb.AppendLine(string.Join(',', fila.Select(Esc)));
        // BOM UTF-8 para que Excel muestre correctamente acentos y eñes.
        return [.. Encoding.UTF8.GetPreamble(), .. Encoding.UTF8.GetBytes(sb.ToString())];
    }

    public static byte[] AXlsx(TablaReporte t)
    {
        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("Reporte");
        ws.Cell(1, 1).Value = t.Titulo;
        ws.Cell(1, 1).Style.Font.Bold = true; ws.Cell(1, 1).Style.Font.FontSize = 14;
        ws.Cell(2, 1).Value = t.Subtitulo;
        ws.Cell(2, 1).Style.Font.FontColor = XLColor.FromHtml("#475569");
        const int filaEnc = 4;
        for (var c = 0; c < t.Columnas.Length; c++)
        {
            var cel = ws.Cell(filaEnc, c + 1);
            cel.Value = t.Columnas[c];
            cel.Style.Font.Bold = true; cel.Style.Font.FontColor = XLColor.White;
            cel.Style.Fill.BackgroundColor = XLColor.FromHtml("#047857");
        }
        for (var r = 0; r < t.Filas.Count; r++)
            for (var c = 0; c < t.Columnas.Length; c++)
                ws.Cell(filaEnc + 1 + r, c + 1).Value = t.Filas[r][c];
        ws.Columns().AdjustToContents();
        ws.SheetView.FreezeRows(filaEnc);
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public static byte[] APdf(TablaReporte t)
    {
        QuestPDF.Settings.License = LicenseType.Community;
        return Document.Create(doc => doc.Page(page =>
        {
            page.Size(PageSizes.A4.Landscape());
            page.Margin(28);
            page.DefaultTextStyle(s => s.FontSize(8.5f).FontColor("#1e293b"));
            page.Header().Column(col =>
            {
                col.Item().Text(t.Titulo).Bold().FontSize(15).FontColor("#047857");
                col.Item().Text(t.Subtitulo).FontSize(9).FontColor("#64748b");
                col.Item().PaddingBottom(6).Text($"Generado el {DateTime.Now.ToString("g", Mx)} · {t.Filas.Count} registro(s)").FontSize(8).FontColor("#94a3b8");
            });
            page.Content().Table(tabla =>
            {
                tabla.ColumnsDefinition(c => { foreach (var _ in t.Columnas) c.RelativeColumn(); });
                tabla.Header(h =>
                {
                    foreach (var col in t.Columnas)
                        h.Cell().Background("#047857").Padding(4).Text(col).Bold().FontColor(Colors.White);
                });
                for (var i = 0; i < t.Filas.Count; i++)
                    foreach (var v in t.Filas[i])
                        tabla.Cell().Background(i % 2 == 0 ? "#ffffff" : "#f1f5f9").BorderBottom(0.5f).BorderColor("#e2e8f0").Padding(3).Text(v);
            });
            page.Footer().AlignRight().Text(x =>
            {
                x.DefaultTextStyle(s => s.FontSize(8).FontColor("#94a3b8"));
                x.Span("RH Manager · Página "); x.CurrentPageNumber(); x.Span(" de "); x.TotalPages();
            });
        })).GeneratePdf();
    }
}
