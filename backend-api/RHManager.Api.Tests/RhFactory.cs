using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RHManager.Api.Data;

namespace RHManager.Api.Tests;

/// <summary>Levanta la API real en memoria con EF InMemory, datos de demostración y almacenamiento temporal.</summary>
public class RhFactory : WebApplicationFactory<Program>
{
    public const string Admin = "admin@rhmanager.demo";
    public const string Rh = "rh@rhmanager.demo";
    public const string Empleado = "empleado@rhmanager.demo";

    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    private readonly string _almacen = Path.Combine(Path.GetTempPath(), "rh-tests-" + Guid.NewGuid().ToString("N"));
    private readonly string _bd = "rh-" + Guid.NewGuid().ToString("N");

    public string RutaAlmacen => _almacen;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("Jwt:Clave", "clave-de-pruebas-automatizadas-0123456789-abcdefghij");
        builder.UseSetting("ConnectionStrings:RHManager", "Server=no-se-usa;Database=x");
        builder.UseSetting("Almacenamiento:Ruta", _almacen);
        builder.UseSetting("Seed:Demo", "true");
        builder.UseSetting("Alertas:Habilitadas", "false");
        builder.ConfigureServices(s =>
        {
            // EF Core 9+ registra también IDbContextOptionsConfiguration: hay que quitarlo para no mezclar proveedores.
            var d = s.Where(x => x.ServiceType == typeof(DbContextOptions<AppDbContext>) || x.ServiceType == typeof(DbContextOptions)
                                 || (x.ServiceType.IsGenericType && x.ServiceType.Name.StartsWith("IDbContextOptionsConfiguration") && x.ServiceType.GenericTypeArguments.Contains(typeof(AppDbContext)))).ToList();
            foreach (var x in d) s.Remove(x);
            s.AddDbContext<AppDbContext>(o => o.UseInMemoryDatabase(_bd));
        });
    }

    public async Task<HttpClient> ClienteAsync(string? email = null, string? password = null)
    {
        var c = CreateClient();
        if (email is null) return c;
        password ??= email switch { Admin => "Admin#2026", Rh => "RH#2026", _ => "Empleado#2026" };
        var r = await c.PostAsJsonAsync("/api/auth/login", new { email, password });
        r.EnsureSuccessStatusCode();
        var cuerpo = await r.Content.ReadFromJsonAsync<JsonElement>();
        c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", cuerpo.GetProperty("token").GetString());
        return c;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        try { if (Directory.Exists(_almacen)) Directory.Delete(_almacen, true); } catch { /* limpieza best-effort */ }
    }
}

public static class HttpExtensiones
{
    public static async Task<JsonElement> JsonAsync(this HttpResponseMessage r) =>
        await r.Content.ReadFromJsonAsync<JsonElement>(RhFactory.Json);
}
