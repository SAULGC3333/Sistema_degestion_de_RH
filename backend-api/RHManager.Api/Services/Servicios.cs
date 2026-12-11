using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Domain;

namespace RHManager.Api.Services;

public class JwtOpciones
{
    public string Clave { get; set; } = "";
    public string Emisor { get; set; } = "RHManager.Api";
    public string Audiencia { get; set; } = "RHManager.Clientes";
    public int ExpiraMinutos { get; set; } = 480;
}

public class AlmacenamientoOpciones
{
    /// <summary>Carpeta raíz de archivos. Relativa al directorio de la aplicación o absoluta.</summary>
    public string Ruta { get; set; } = "storage";
    public int TamanoMaximoMb { get; set; } = 10;
}

public class TokenService(Microsoft.Extensions.Options.IOptions<JwtOpciones> opciones)
{
    private readonly JwtOpciones _o = opciones.Value;

    public (string Token, DateTime Expira) Crear(Usuario usuario, IEnumerable<string> permisos)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, usuario.Id.ToString()),
            new(ClaimTypes.NameIdentifier, usuario.Id.ToString()),
            new(ClaimTypes.Email, usuario.Email),
            new(ClaimTypes.Name, usuario.NombreCompleto),
            new(ClaimTypes.Role, usuario.Rol.Nombre),
        };
        if (usuario.EmpleadoId is { } eid) claims.Add(new Claim("empleadoId", eid.ToString()));
        claims.AddRange(permisos.Select(p => new Claim("permiso", p)));

        var expira = DateTime.UtcNow.AddMinutes(_o.ExpiraMinutos);
        var cred = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_o.Clave)), SecurityAlgorithms.HmacSha256);
        var jwt = new JwtSecurityToken(_o.Emisor, _o.Audiencia, claims, expires: expira, signingCredentials: cred);
        return (new JwtSecurityTokenHandler().WriteToken(jwt), expira);
    }
}

public class AuditoriaService(AppDbContext db, IHttpContextAccessor http)
{
    public async Task RegistrarAsync(string accion, string entidad, object? entidadId = null, string? detalle = null)
    {
        var ctx = http.HttpContext;
        var u = ctx?.User;
        db.HistorialAuditoria.Add(new HistorialAuditoria
        {
            UsuarioId = u?.Identity?.IsAuthenticated == true ? u.UsuarioId() : null,
            UsuarioEmail = u?.FindFirstValue(ClaimTypes.Email) ?? "",
            Accion = accion,
            Entidad = entidad,
            EntidadId = entidadId?.ToString(),
            Detalle = detalle is { Length: > 1000 } ? detalle[..1000] : detalle,
            DireccionIp = ctx?.Connection.RemoteIpAddress?.ToString(),
        });
        await db.SaveChangesAsync();
    }
}

public class NotificacionService(AppDbContext db)
{
    /// <summary>Notifica a todos los usuarios activos con alguno de los roles indicados.</summary>
    public async Task NotificarPersonalRhAsync(string titulo, string mensaje, string tipo = "info", string? enlace = null)
    {
        var ids = await db.Usuarios
            .Where(u => u.Activo && (u.Rol.Nombre == Roles.Administrador || u.Rol.Nombre == Roles.RecursosHumanos))
            .Select(u => u.Id).ToListAsync();
        foreach (var id in ids)
            db.Notificaciones.Add(new Notificacion { UsuarioId = id, Titulo = titulo, Mensaje = mensaje, Tipo = tipo, Enlace = enlace });
        await db.SaveChangesAsync();
    }

    public async Task NotificarEmpleadoAsync(int empleadoId, string titulo, string mensaje, string tipo = "info", string? enlace = null)
    {
        var uid = await db.Usuarios.Where(u => u.EmpleadoId == empleadoId && u.Activo).Select(u => (int?)u.Id).FirstOrDefaultAsync();
        if (uid is null) return;
        db.Notificaciones.Add(new Notificacion { UsuarioId = uid.Value, Titulo = titulo, Mensaje = mensaje, Tipo = tipo, Enlace = enlace });
        await db.SaveChangesAsync();
    }
}

/// <summary>Almacenamiento de archivos en disco, fuera de wwwroot. Solo accesible mediante endpoints autorizados.</summary>
public class AlmacenamientoService
{
    private static readonly Dictionary<string, string> ExtensionesPermitidas = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf",
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
    };

    private readonly string _raiz;
    private readonly long _maxBytes;

    public AlmacenamientoService(Microsoft.Extensions.Options.IOptions<AlmacenamientoOpciones> o, IHostEnvironment env)
    {
        var ruta = o.Value.Ruta;
        _raiz = Path.GetFullPath(Path.IsPathRooted(ruta) ? ruta : Path.Combine(env.ContentRootPath, ruta));
        _maxBytes = o.Value.TamanoMaximoMb * 1024L * 1024L;
        Directory.CreateDirectory(_raiz);
    }

    public string Raiz => _raiz;
    public long MaximoBytes => _maxBytes;

    /// <summary>Valida extensión, tamaño y firma real del archivo (no confía en el Content-Type del cliente).</summary>
    public static string ValidarYObtenerTipo(string nombre, byte[] contenido, long maxBytes)
    {
        if (contenido.Length == 0) throw new ReglaNegocioException("El archivo está vacío.");
        if (contenido.Length > maxBytes) throw new ReglaNegocioException($"El archivo excede el tamaño máximo de {maxBytes / 1024 / 1024} MB.");
        var ext = Path.GetExtension(nombre);
        if (!ExtensionesPermitidas.TryGetValue(ext, out var tipo))
            throw new ReglaNegocioException("Formato no permitido. Solo se aceptan archivos PDF, PNG o JPG.");

        var firmaValida = tipo switch
        {
            "application/pdf" => contenido.Length > 4 && contenido[0] == 0x25 && contenido[1] == 0x50 && contenido[2] == 0x44 && contenido[3] == 0x46,
            "image/png" => contenido.Length > 8 && contenido[0] == 0x89 && contenido[1] == 0x50 && contenido[2] == 0x4E && contenido[3] == 0x47,
            "image/jpeg" => contenido.Length > 3 && contenido[0] == 0xFF && contenido[1] == 0xD8 && contenido[2] == 0xFF,
            _ => false,
        };
        if (!firmaValida) throw new ReglaNegocioException("El contenido del archivo no corresponde a su extensión.");
        return tipo;
    }

    public async Task<(string Ruta, string ContentType, long Tamano)> GuardarAsync(int empleadoId, string nombreOriginal, byte[] contenido)
    {
        var tipo = ValidarYObtenerTipo(nombreOriginal, contenido, _maxBytes);
        return await GuardarInternoAsync(empleadoId, Path.GetExtension(nombreOriginal).ToLowerInvariant(), contenido, tipo);
    }

    /// <summary>Guarda un archivo generado por el sistema (por ejemplo, un contrato PDF).</summary>
    public Task<(string Ruta, string ContentType, long Tamano)> GuardarGeneradoAsync(int empleadoId, byte[] pdf) =>
        GuardarInternoAsync(empleadoId, ".pdf", pdf, "application/pdf");

    private async Task<(string, string, long)> GuardarInternoAsync(int empleadoId, string ext, byte[] contenido, string tipo)
    {
        var relativa = Path.Combine("empleados", empleadoId.ToString(), $"{Guid.NewGuid():N}{ext}");
        var completa = Resolver(relativa);
        Directory.CreateDirectory(Path.GetDirectoryName(completa)!);
        await File.WriteAllBytesAsync(completa, contenido);
        return (relativa.Replace('\\', '/'), tipo, contenido.Length);
    }

    public Stream Abrir(string rutaRelativa)
    {
        var completa = Resolver(rutaRelativa);
        if (!File.Exists(completa)) throw new NoEncontradoException("El archivo ya no existe en el almacenamiento.");
        return new FileStream(completa, FileMode.Open, FileAccess.Read, FileShare.Read);
    }

    public void Eliminar(string rutaRelativa)
    {
        var completa = Resolver(rutaRelativa);
        if (File.Exists(completa)) File.Delete(completa);
    }

    /// <summary>Resuelve una ruta relativa evitando salir de la raíz (path traversal).</summary>
    private string Resolver(string relativa)
    {
        var completa = Path.GetFullPath(Path.Combine(_raiz, relativa));
        if (!completa.StartsWith(_raiz + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new ProhibidoException("Ruta de archivo inválida.");
        return completa;
    }
}
