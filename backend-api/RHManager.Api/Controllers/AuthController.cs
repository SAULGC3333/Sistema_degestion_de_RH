using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Dtos;
using RHManager.Api.Services;

namespace RHManager.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(AppDbContext db, TokenService tokens, AuditoriaService auditoria) : ControllerBase
{
    private const int MaxIntentos = 5;
    private static readonly TimeSpan Bloqueo = TimeSpan.FromMinutes(5);

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<LoginRespuestaDto>> Login(LoginDto dto)
    {
        var email = dto.Email.Trim().ToLowerInvariant();
        var usuario = await db.Usuarios.Include(u => u.Rol).ThenInclude(r => r.Permisos).ThenInclude(rp => rp.Permiso)
            .FirstOrDefaultAsync(u => u.Email == email);

        // Mensaje genérico para no revelar si el correo existe.
        const string credencialesInvalidas = "Correo o contraseña incorrectos.";

        if (usuario is null)
        {
            await auditoria.RegistrarAsync("LOGIN_FALLIDO", "Usuario", null, $"Correo desconocido: {email}");
            return Unauthorized(Problema(credencialesInvalidas));
        }
        if (usuario.BloqueadoHasta is { } hasta && hasta > DateTime.UtcNow)
            return StatusCode(429, Problema($"Cuenta bloqueada temporalmente por intentos fallidos. Intente de nuevo en {Math.Ceiling((hasta - DateTime.UtcNow).TotalMinutes)} minuto(s)."));

        if (!BCrypt.Net.BCrypt.Verify(dto.Password, usuario.PasswordHash))
        {
            usuario.IntentosFallidos++;
            if (usuario.IntentosFallidos >= MaxIntentos)
            {
                usuario.BloqueadoHasta = DateTime.UtcNow.Add(Bloqueo);
                usuario.IntentosFallidos = 0;
            }
            await db.SaveChangesAsync();
            await auditoria.RegistrarAsync("LOGIN_FALLIDO", "Usuario", usuario.Id, usuario.Email);
            return Unauthorized(Problema(credencialesInvalidas));
        }
        if (!usuario.Activo)
            return Unauthorized(Problema("La cuenta está desactivada. Contacte al administrador."));

        usuario.IntentosFallidos = 0;
        usuario.BloqueadoHasta = null;
        usuario.UltimoAcceso = DateTime.UtcNow;
        await db.SaveChangesAsync();

        var permisos = usuario.Rol.Permisos.Select(p => p.Permiso.Clave).OrderBy(p => p).ToArray();
        var (token, expira) = tokens.Crear(usuario, permisos);
        await auditoria.RegistrarAsync("LOGIN", "Usuario", usuario.Id, usuario.Email);
        return new LoginRespuestaDto(token, expira,
            new UsuarioSesionDto(usuario.Id, usuario.Email, usuario.NombreCompleto, usuario.Rol.Nombre, usuario.EmpleadoId, permisos));
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<UsuarioSesionDto> Me()
    {
        var u = await db.Usuarios.AsNoTracking().Include(x => x.Rol).ThenInclude(r => r.Permisos).ThenInclude(rp => rp.Permiso)
            .FirstOrDefaultAsync(x => x.Id == User.UsuarioId()) ?? throw new NoEncontradoException("Usuario no encontrado.");
        return new UsuarioSesionDto(u.Id, u.Email, u.NombreCompleto, u.Rol.Nombre, u.EmpleadoId,
            u.Rol.Permisos.Select(p => p.Permiso.Clave).OrderBy(p => p).ToArray());
    }

    [HttpPost("cambiar-password")]
    [Authorize]
    public async Task<IActionResult> CambiarPassword(CambiarPasswordDto dto)
    {
        var u = await db.Usuarios.FindAsync(User.UsuarioId()) ?? throw new NoEncontradoException("Usuario no encontrado.");
        if (!BCrypt.Net.BCrypt.Verify(dto.PasswordActual, u.PasswordHash))
            throw new ReglaNegocioException("La contraseña actual no es correcta.");
        u.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.PasswordNueva, 11);
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("CAMBIO_PASSWORD", "Usuario", u.Id);
        return NoContent();
    }

    private static object Problema(string detalle) => new { status = 401, title = "No autorizado", detail = detalle };
}
