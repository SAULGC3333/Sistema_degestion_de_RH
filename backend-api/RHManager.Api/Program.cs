using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authorization.Policy;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Domain;
using RHManager.Api.Services;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// ---------- Configuración ----------
builder.Services.Configure<JwtOpciones>(config.GetSection("Jwt"));
builder.Services.Configure<AlmacenamientoOpciones>(config.GetSection("Almacenamiento"));
var jwt = config.GetSection("Jwt").Get<JwtOpciones>() ?? new JwtOpciones();
if (string.IsNullOrWhiteSpace(jwt.Clave) || jwt.Clave.Length < 32)
    throw new InvalidOperationException("Debe configurar la variable de entorno Jwt__Clave con al menos 32 caracteres.");

// ---------- Base de datos ----------
builder.Services.AddDbContext<AppDbContext>(o =>
{
    var cs = config.GetConnectionString("RHManager")
             ?? throw new InvalidOperationException("Falta la cadena de conexión ConnectionStrings__RHManager.");
    o.UseSqlServer(cs, sql => sql.EnableRetryOnFailure(3));
});

// ---------- Servicios ----------
builder.Services.AddHttpContextAccessor();
builder.Services.AddSingleton<TokenService>();
builder.Services.AddSingleton<AlmacenamientoService>();
builder.Services.AddSingleton<ContratoPdfService>();
builder.Services.AddScoped<AuditoriaService>();
builder.Services.AddScoped<NotificacionService>();
builder.Services.AddScoped<MovimientosService>();
builder.Services.AddScoped<ReportesService>();
builder.Services.AddHostedService<AlertasContratosService>();

builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()))
    .ConfigureApiBehaviorOptions(o =>
    {
        // Errores de validación en español y con formato uniforme.
        o.InvalidModelStateResponseFactory = ctx =>
        {
            var errores = ctx.ModelState.Where(kv => kv.Value is { Errors.Count: > 0 })
                .ToDictionary(kv => kv.Key, kv => kv.Value!.Errors
                    .Select(e => e.Exception is not null || string.IsNullOrWhiteSpace(e.ErrorMessage) || e.ErrorMessage.Contains("JSON")
                        ? $"El valor del campo '{kv.Key.TrimStart('$', '.')}' no es válido."
                        : e.ErrorMessage).ToArray());
            var problema = new ValidationProblemDetails(errores)
            {
                Status = 400, Title = "Datos no válidos",
                Detail = string.Join(" ", errores.Values.SelectMany(v => v).Take(3)),
                Instance = ctx.HttpContext.Request.Path,
            };
            return new BadRequestObjectResult(problema) { ContentTypes = { "application/problem+json" } };
        };
    });

// ---------- Autenticación JWT y autorización por permisos ----------
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true, ValidIssuer = jwt.Emisor,
        ValidateAudience = true, ValidAudience = jwt.Audiencia,
        ValidateIssuerSigningKey = true, IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Clave)),
        ValidateLifetime = true, ClockSkew = TimeSpan.FromMinutes(1),
    };
    o.Events = new JwtBearerEvents
    {
        OnChallenge = async ctx =>
        {
            ctx.HandleResponse();
            await ProblemaHttp.EscribirAsync(ctx.HttpContext, 401, "No autorizado", "Su sesión no es válida o expiró. Inicie sesión nuevamente.");
        },
    };
});
builder.Services.AddAuthorization(o =>
{
    foreach (var (clave, _) in Permisos.Todos) o.AddPolicy(clave, p => p.RequireAuthenticatedUser().RequireClaim("permiso", clave));
});
builder.Services.AddSingleton<IAuthorizationMiddlewareResultHandler, ResultadoAutorizacionEspanol>();

// ---------- CORS (web y Expo) ----------
builder.Services.AddCors(o => o.AddPolicy("Clientes", p =>
{
    var origenes = config.GetSection("Cors:Origenes").Get<string[]>() ?? [];
    if (origenes.Length > 0) p.WithOrigins(origenes);
    if (builder.Environment.IsDevelopment())
        // En desarrollo se aceptan localhost y direcciones de la red local (Vite, Expo web, Expo Go).
        p.SetIsOriginAllowed(origen => Uri.TryCreate(origen, UriKind.Absolute, out var u) && EsOrigenLocal(u.Host));
    p.AllowAnyHeader().AllowAnyMethod().WithExposedHeaders("Content-Disposition");
}));

// ---------- Swagger ----------
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "RH Manager API", Version = "v1", Description = "API REST del Sistema de Gestión de Recursos Humanos. Desarrollado por Saul Guzman Castillo (12 de agosto – 6 de diciembre de 2026)." });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT",
        Description = "Pegue el token JWT obtenido en /api/auth/login.",
    });
    c.AddSecurityRequirement(doc => new OpenApiSecurityRequirement { [new OpenApiSecuritySchemeReference("Bearer", doc)] = [] });
});

var app = builder.Build();

// ---------- Migraciones y datos iniciales ----------
if (config.GetValue("Seed:Habilitado", true))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (db.Database.IsRelational()) await db.Database.MigrateAsync();
    else await db.Database.EnsureCreatedAsync();
    await DbSeeder.SembrarAsync(scope.ServiceProvider);
}

// ---------- Pipeline ----------
app.UseMiddleware<ManejoErroresMiddleware>();
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers.XContentTypeOptions = "nosniff";
    ctx.Response.Headers["X-Frame-Options"] = "DENY";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    await next();
});
app.UseCors("Clientes");
if (app.Environment.IsDevelopment() || config.GetValue<bool>("Swagger:Habilitado"))
{
    app.UseSwagger();
    app.UseSwaggerUI(c => c.DocumentTitle = "RH Manager API");
}
app.UseAuthentication();
app.UseAuthorization();
app.MapGet("/api/salud", () => Results.Ok(new { estado = "ok", servicio = "RH Manager API", hora = DateTime.UtcNow })).AllowAnonymous();
app.MapControllers();

app.Run();

static bool EsOrigenLocal(string host)
{
    if (host is "localhost" or "127.0.0.1") return true;
    if (!System.Net.IPAddress.TryParse(host, out var ip)) return false;
    var b = ip.GetAddressBytes();
    return b.Length == 4 && (b[0] == 10 || (b[0] == 192 && b[1] == 168) || (b[0] == 172 && b[1] is >= 16 and <= 31));
}

/// <summary>Respuestas 403 con mensaje en español (el 401 lo maneja el evento OnChallenge de JWT).</summary>
class ResultadoAutorizacionEspanol : IAuthorizationMiddlewareResultHandler
{
    private readonly AuthorizationMiddlewareResultHandler _predeterminado = new();

    public async Task HandleAsync(RequestDelegate next, HttpContext ctx, AuthorizationPolicy policy, PolicyAuthorizationResult result)
    {
        if (result.Forbidden && ctx.User.Identity?.IsAuthenticated == true)
        {
            await ProblemaHttp.EscribirAsync(ctx, 403, "Acceso denegado", "No tiene permiso para realizar esta acción.");
            return;
        }
        await _predeterminado.HandleAsync(next, ctx, policy, result);
    }
}

public partial class Program;
