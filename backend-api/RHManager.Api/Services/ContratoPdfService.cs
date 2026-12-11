using System.Globalization;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using RHManager.Api.Common;
using RHManager.Api.Domain;

namespace RHManager.Api.Services;

/// <summary>Genera el PDF de un contrato reemplazando los marcadores {{...}} de la plantilla editable.</summary>
public class ContratoPdfService(IConfiguration config)
{
    private static readonly CultureInfo Mx = new("es-MX");

    public static readonly string[] Marcadores =
    [
        "{{Empresa.Nombre}}", "{{Empleado.NombreCompleto}}", "{{Empleado.NumeroEmpleado}}", "{{Empleado.Curp}}", "{{Empleado.Rfc}}",
        "{{Empleado.Nss}}", "{{Empleado.Domicilio}}", "{{Empleado.Puesto}}", "{{Empleado.Departamento}}", "{{Contrato.Folio}}",
        "{{Contrato.Tipo}}", "{{Contrato.FechaInicio}}", "{{Contrato.FechaVencimiento}}", "{{Contrato.Salario}}", "{{Fecha.Hoy}}",
    ];

    public static string FormatoFecha(DateOnly f) => f.ToDateTime(TimeOnly.MinValue).ToString("d 'de' MMMM 'de' yyyy", Mx);

    public string Renderizar(PlantillaContrato plantilla, Contrato c, Empleado e)
    {
        var valores = new Dictionary<string, string>
        {
            ["{{Empresa.Nombre}}"] = config["Empresa:Nombre"] ?? "Aurora Corporativo Mexicano, S.A. de C.V. (empresa ficticia)",
            ["{{Empleado.NombreCompleto}}"] = e.NombreCompleto,
            ["{{Empleado.NumeroEmpleado}}"] = e.NumeroEmpleado,
            ["{{Empleado.Curp}}"] = e.Curp,
            ["{{Empleado.Rfc}}"] = e.Rfc,
            ["{{Empleado.Nss}}"] = e.Nss,
            ["{{Empleado.Domicilio}}"] = e.Domicilio,
            ["{{Empleado.Puesto}}"] = e.Puesto?.Nombre ?? "",
            ["{{Empleado.Departamento}}"] = e.Departamento?.Nombre ?? "",
            ["{{Contrato.Folio}}"] = c.Folio,
            ["{{Contrato.Tipo}}"] = Etiquetas.De(c.Tipo),
            ["{{Contrato.FechaInicio}}"] = FormatoFecha(c.FechaInicio),
            ["{{Contrato.FechaVencimiento}}"] = c.FechaVencimiento is { } v ? FormatoFecha(v) : "tiempo indeterminado",
            ["{{Contrato.Salario}}"] = c.Salario.ToString("C2", Mx) + " MXN mensuales",
            ["{{Fecha.Hoy}}"] = FormatoFecha(DateOnly.FromDateTime(DateTime.Today)),
        };
        var texto = plantilla.Contenido;
        foreach (var (clave, valor) in valores) texto = texto.Replace(clave, valor, StringComparison.OrdinalIgnoreCase);
        return texto;
    }

    public byte[] Generar(PlantillaContrato plantilla, Contrato c, Empleado e)
    {
        QuestPDF.Settings.License = LicenseType.Community;
        var cuerpo = Renderizar(plantilla, c, e);
        var empresa = config["Empresa:Nombre"] ?? "Aurora Corporativo Mexicano, S.A. de C.V. (empresa ficticia)";
        var esmeralda = "#047857";

        return Document.Create(doc => doc.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.Margin(45);
            page.DefaultTextStyle(t => t.FontSize(10.5f).FontColor("#1e293b").LineHeight(1.4f));

            page.Header().Column(col =>
            {
                col.Item().Background("#fef3c7").Border(1).BorderColor("#d97706").Padding(6)
                    .Text("DOCUMENTO DE DEMOSTRACIÓN — Ejemplo ilustrativo. No constituye un contrato laboral legal ni oficial.")
                    .FontSize(8.5f).Bold().FontColor("#92400e").AlignCenter();
                col.Item().PaddingTop(10).Row(r =>
                {
                    r.RelativeItem().Text(empresa).Bold().FontSize(12).FontColor(esmeralda);
                    r.ConstantItem(150).AlignRight().Text($"Folio: {c.Folio}").FontSize(9).FontColor("#475569");
                });
                col.Item().PaddingTop(4).LineHorizontal(1.5f).LineColor(esmeralda);
            });

            page.Content().PaddingVertical(14).Column(col =>
            {
                col.Item().AlignCenter().Text(plantilla.Nombre.ToUpper(Mx)).Bold().FontSize(13);
                col.Spacing(8);
                foreach (var parrafo in cuerpo.Replace("\r\n", "\n").Split("\n\n", StringSplitOptions.RemoveEmptyEntries))
                    col.Item().Text(parrafo.Trim()).Justify();

                col.Item().PaddingTop(40).Row(r =>
                {
                    r.RelativeItem().Column(f =>
                    {
                        f.Item().PaddingHorizontal(15).LineHorizontal(0.8f);
                        f.Item().AlignCenter().Text("POR LA EMPRESA").FontSize(9).Bold();
                        f.Item().AlignCenter().Text("Representante legal (ficticio)").FontSize(8.5f).FontColor("#64748b");
                    });
                    r.ConstantItem(30);
                    r.RelativeItem().Column(f =>
                    {
                        f.Item().PaddingHorizontal(15).LineHorizontal(0.8f);
                        f.Item().AlignCenter().Text("EL TRABAJADOR").FontSize(9).Bold();
                        f.Item().AlignCenter().Text(e.NombreCompleto).FontSize(8.5f).FontColor("#64748b");
                    });
                });
            });

            page.Footer().Row(r =>
            {
                r.RelativeItem().Text($"RH Manager · Generado el {DateTime.Now.ToString("g", Mx)}").FontSize(8).FontColor("#94a3b8");
                r.RelativeItem().AlignRight().Text(t =>
                {
                    t.DefaultTextStyle(s => s.FontSize(8).FontColor("#94a3b8"));
                    t.Span("Página "); t.CurrentPageNumber(); t.Span(" de "); t.TotalPages();
                });
            });
        })).GeneratePdf();
    }
}
