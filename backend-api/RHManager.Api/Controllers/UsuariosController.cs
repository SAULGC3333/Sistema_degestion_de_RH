using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RHManager.Api.Common;
using RHManager.Api.Data;
using RHManager.Api.Domain;
using RHManager.Api.Dtos;
using RHManager.Api.Services;

namespace RHManager.Api.Controllers;

[ApiController]
[Route("api")]
[Authorize(Policy = Permisos.UsuariosGestionar)]
public class UsuariosController(AppDbContext db, AuditoriaService auditoria) : ControllerBase
{
    private IQueryable<UsuarioDto> Proyeccion() => db.Usuarios.AsNoTracking().OrderBy(u => u.NombreCompleto)
        .Select(u => new UsuarioDto(u.Id, u.Email, u.NombreCompleto, u.RolId, u.Rol.Nombre, u.EmpleadoId,
            u.Empleado == null ? null : u.Empleado.Nombres + " " + u.Empleado.ApellidoPaterno, u.Activo, u.UltimoAcceso));

    [HttpGet("usuarios")]
    public async Task<IEnumerable<UsuarioDto>> Listar() => await Proyeccion().ToListAsync();

    [HttpPost("usuarios")]
    public async Task<ActionResult<UsuarioDto>> Crear(UsuarioGuardarDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Password)) throw new ReglaNegocioException("La contraseña es obligatoria para un usuario nuevo.");
        var email = dto.Email.Trim().ToLowerInvariant();
        await ValidarAsync(dto, email, null);
        var u = new Usuario
        {
            Email = email, NombreCompleto = dto.NombreCompleto.Trim(), RolId = dto.RolId, EmpleadoId = dto.EmpleadoId,
            Activo = dto.Activo, PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password, 11),
        };
        db.Usuarios.Add(u);
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("CREAR", "Usuario", u.Id, u.Email);
        return StatusCode(201, await Proyeccion().FirstAsync(x => x.Id == u.Id));
    }

    [HttpPut("usuarios/{id:int}")]
    public async Task<UsuarioDto> Actualizar(int id, UsuarioGuardarDto dto)
    {
        var u = await db.Usuarios.FindAsync(id) ?? throw new NoEncontradoException("Usuario no encontrado.");
        var email = dto.Email.Trim().ToLowerInvariant();
        await ValidarAsync(dto, email, id);

        // Evita que el último administrador activo se quite el acceso por error.
        var rolAdmin = await db.Roles.FirstAsync(r => r.Nombre == Roles.Administrador);
        if (u.RolId == rolAdmin.Id && (dto.RolId != rolAdmin.Id || !dto.Activo)
            && !await db.Usuarios.AnyAsync(x => x.Id != id && x.RolId == rolAdmin.Id && x.Activo))
            throw new ReglaNegocioException("Debe existir al menos un administrador activo.");

        u.Email = email; u.NombreCompleto = dto.NombreCompleto.Trim(); u.RolId = dto.RolId;
        u.EmpleadoId = dto.EmpleadoId; u.Activo = dto.Activo;
        if (!string.IsNullOrWhiteSpace(dto.Password)) u.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password, 11);
        if (dto.Activo) { u.BloqueadoHasta = null; u.IntentosFallidos = 0; }
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ACTUALIZAR", "Usuario", u.Id, $"{u.Email} (activo: {u.Activo})");
        return await Proyeccion().FirstAsync(x => x.Id == id);
    }

    private async Task ValidarAsync(UsuarioGuardarDto dto, string email, int? idActual)
    {
        if (await db.Usuarios.AnyAsync(u => u.Email == email && u.Id != idActual)) throw new ConflictoException("Ya existe un usuario con ese correo electrónico.");
        var rol = await db.Roles.FindAsync(dto.RolId) ?? throw new ReglaNegocioException("El rol seleccionado no existe.");
        if (dto.EmpleadoId is { } eid)
        {
            if (!await db.Empleados.AnyAsync(e => e.Id == eid)) throw new ReglaNegocioException("El empleado vinculado no existe.");
            if (await db.Usuarios.AnyAsync(u => u.EmpleadoId == eid && u.Id != idActual)) throw new ConflictoException("Ese empleado ya tiene un usuario asignado.");
        }
        else if (rol.Nombre == Roles.Empleado) throw new ReglaNegocioException("Un usuario con rol Empleado debe estar vinculado a un empleado.");
    }

    // ---------- Roles y permisos ----------
    [HttpGet("roles")]
    public async Task<IEnumerable<RolDto>> ListarRoles()
    {
        var roles = await db.Roles.AsNoTracking().Include(r => r.Permisos).ThenInclude(rp => rp.Permiso).OrderBy(r => r.Id).ToListAsync();
        return roles.Select(r => new RolDto(r.Id, r.Nombre, r.Descripcion, r.Permisos.Select(p => p.Permiso.Clave).OrderBy(x => x).ToArray()));
    }

    [HttpGet("permisos")]
    public async Task<IEnumerable<PermisoDto>> PermisosCatalogo() =>
        await db.Permisos.AsNoTracking().OrderBy(p => p.Clave).Select(p => new PermisoDto(p.Id, p.Clave, p.Descripcion)).ToListAsync();

    /// <summary>Los cambios aplican en el siguiente inicio de sesión de cada usuario (los permisos viajan dentro del JWT).</summary>
    [HttpPut("roles/{id:int}/permisos")]
    public async Task<RolDto> ActualizarPermisos(int id, RolPermisosDto dto)
    {
        var rol = await db.Roles.Include(r => r.Permisos).FirstOrDefaultAsync(r => r.Id == id) ?? throw new NoEncontradoException("Rol no encontrado.");
        if (rol.Nombre == Roles.Administrador) throw new ReglaNegocioException("Los permisos del rol Administrador no pueden modificarse.");
        var claves = dto.Permisos.Distinct().ToList();
        var permisos = await db.Permisos.Where(p => claves.Contains(p.Clave)).ToListAsync();
        if (permisos.Count != claves.Count) throw new ReglaNegocioException("Se indicó un permiso que no existe.");

        db.RolesPermisos.RemoveRange(rol.Permisos);
        foreach (var p in permisos) db.RolesPermisos.Add(new RolPermiso { RolId = rol.Id, PermisoId = p.Id });
        await db.SaveChangesAsync();
        await auditoria.RegistrarAsync("ACTUALIZAR_PERMISOS", "Rol", rol.Id, $"{rol.Nombre}: {string.Join(", ", claves)}");
        return new RolDto(rol.Id, rol.Nombre, rol.Descripcion, claves.OrderBy(c => c).ToArray());
    }
}
