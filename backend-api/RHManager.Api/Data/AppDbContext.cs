using Microsoft.EntityFrameworkCore;
using RHManager.Api.Domain;

namespace RHManager.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Rol> Roles => Set<Rol>();
    public DbSet<Permiso> Permisos => Set<Permiso>();
    public DbSet<RolPermiso> RolesPermisos => Set<RolPermiso>();
    public DbSet<Usuario> Usuarios => Set<Usuario>();
    public DbSet<Departamento> Departamentos => Set<Departamento>();
    public DbSet<Puesto> Puestos => Set<Puesto>();
    public DbSet<Empleado> Empleados => Set<Empleado>();
    public DbSet<Expediente> Expedientes => Set<Expediente>();
    public DbSet<Documento> Documentos => Set<Documento>();
    public DbSet<PlantillaContrato> PlantillasContrato => Set<PlantillaContrato>();
    public DbSet<Contrato> Contratos => Set<Contrato>();
    public DbSet<MovimientoLaboral> MovimientosLaborales => Set<MovimientoLaboral>();
    public DbSet<Notificacion> Notificaciones => Set<Notificacion>();
    public DbSet<HistorialAuditoria> HistorialAuditoria => Set<HistorialAuditoria>();

    protected override void ConfigureConventions(ModelConfigurationBuilder cb)
    {
        // Los enumerados se guardan como texto legible en SQL Server.
        cb.Properties<TipoContrato>().HaveConversion<string>().HaveMaxLength(30);
        cb.Properties<EstadoLaboral>().HaveConversion<string>().HaveMaxLength(20);
        cb.Properties<TipoDocumento>().HaveConversion<string>().HaveMaxLength(40);
        cb.Properties<EstadoValidacion>().HaveConversion<string>().HaveMaxLength(20);
        cb.Properties<TipoMovimiento>().HaveConversion<string>().HaveMaxLength(10);
        cb.Properties<decimal>().HavePrecision(18, 2);
    }

    protected override void OnModelCreating(ModelBuilder mb)
    {
        // Todas las relaciones son Restrict para conservar el historial laboral;
        // se sobrescriben solo donde el borrado en cascada es seguro.
        foreach (var fk in mb.Model.GetEntityTypes().SelectMany(e => e.GetForeignKeys()))
            fk.DeleteBehavior = DeleteBehavior.Restrict;

        mb.Entity<Rol>(e =>
        {
            e.Property(x => x.Nombre).HasMaxLength(50).IsRequired();
            e.Property(x => x.Descripcion).HasMaxLength(250);
            e.HasIndex(x => x.Nombre).IsUnique();
        });

        mb.Entity<Permiso>(e =>
        {
            e.Property(x => x.Clave).HasMaxLength(60).IsRequired();
            e.Property(x => x.Descripcion).HasMaxLength(250);
            e.HasIndex(x => x.Clave).IsUnique();
        });

        mb.Entity<RolPermiso>(e =>
        {
            e.HasKey(x => new { x.RolId, x.PermisoId });
            e.HasOne(x => x.Rol).WithMany(r => r.Permisos).HasForeignKey(x => x.RolId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Permiso).WithMany().HasForeignKey(x => x.PermisoId).OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<Usuario>(e =>
        {
            e.Property(x => x.Email).HasMaxLength(150).IsRequired();
            e.Property(x => x.PasswordHash).HasMaxLength(100).IsRequired();
            e.Property(x => x.NombreCompleto).HasMaxLength(150).IsRequired();
            e.HasIndex(x => x.Email).IsUnique();
            e.HasIndex(x => x.EmpleadoId).IsUnique().HasFilter("[EmpleadoId] IS NOT NULL");
            e.HasOne(x => x.Empleado).WithMany().HasForeignKey(x => x.EmpleadoId);
        });

        mb.Entity<Departamento>(e =>
        {
            e.Property(x => x.Nombre).HasMaxLength(100).IsRequired();
            e.Property(x => x.Descripcion).HasMaxLength(300);
            e.HasIndex(x => x.Nombre).IsUnique();
            e.HasOne(x => x.Responsable).WithMany().HasForeignKey(x => x.ResponsableId);
        });

        mb.Entity<Puesto>(e =>
        {
            e.Property(x => x.Nombre).HasMaxLength(100).IsRequired();
            e.Property(x => x.Descripcion).HasMaxLength(300);
            e.HasIndex(x => new { x.DepartamentoId, x.Nombre }).IsUnique();
            e.HasOne(x => x.Departamento).WithMany(d => d.Puestos).HasForeignKey(x => x.DepartamentoId);
            e.ToTable(t => t.HasCheckConstraint("CK_Puesto_Salarios", "[SalarioMinimo] >= 0 AND [SalarioMaximo] >= [SalarioMinimo]"));
        });

        mb.Entity<Empleado>(e =>
        {
            e.Property(x => x.NumeroEmpleado).HasMaxLength(20).IsRequired();
            e.Property(x => x.Nombres).HasMaxLength(100).IsRequired();
            e.Property(x => x.ApellidoPaterno).HasMaxLength(60).IsRequired();
            e.Property(x => x.ApellidoMaterno).HasMaxLength(60);
            e.Property(x => x.Curp).HasMaxLength(18).IsRequired();
            e.Property(x => x.Rfc).HasMaxLength(13).IsRequired();
            e.Property(x => x.Nss).HasMaxLength(11).IsRequired();
            e.Property(x => x.Telefono).HasMaxLength(20).IsRequired();
            e.Property(x => x.Correo).HasMaxLength(150).IsRequired();
            e.Property(x => x.Domicilio).HasMaxLength(300).IsRequired();
            e.Property(x => x.ContactoEmergenciaNombre).HasMaxLength(150).IsRequired();
            e.Property(x => x.ContactoEmergenciaTelefono).HasMaxLength(20).IsRequired();
            e.Property(x => x.ContactoEmergenciaParentesco).HasMaxLength(50);
            e.Ignore(x => x.NombreCompleto);
            e.HasIndex(x => x.NumeroEmpleado).IsUnique();
            e.HasIndex(x => x.Curp).IsUnique();
            e.HasIndex(x => x.Rfc).IsUnique();
            e.HasIndex(x => new { x.Estado, x.DepartamentoId });
            e.HasIndex(x => new { x.ApellidoPaterno, x.Nombres });
            e.HasOne(x => x.Departamento).WithMany(d => d.Empleados).HasForeignKey(x => x.DepartamentoId);
            e.HasOne(x => x.Puesto).WithMany().HasForeignKey(x => x.PuestoId);
            e.ToTable(t => t.HasCheckConstraint("CK_Empleado_Salario", "[Salario] >= 0"));
        });

        mb.Entity<Expediente>(e =>
        {
            e.Property(x => x.Observaciones).HasMaxLength(500);
            e.HasIndex(x => x.EmpleadoId).IsUnique();
            e.HasOne(x => x.Empleado).WithOne(x => x.Expediente).HasForeignKey<Expediente>(x => x.EmpleadoId);
        });

        mb.Entity<Documento>(e =>
        {
            e.Property(x => x.NombreArchivo).HasMaxLength(255).IsRequired();
            e.Property(x => x.RutaAlmacenada).HasMaxLength(400).IsRequired();
            e.Property(x => x.ContentType).HasMaxLength(100).IsRequired();
            e.Property(x => x.Observaciones).HasMaxLength(500);
            e.HasIndex(x => new { x.ExpedienteId, x.Tipo });
            e.HasOne(x => x.Expediente).WithMany(x => x.Documentos).HasForeignKey(x => x.ExpedienteId);
            e.HasOne(x => x.CargadoPor).WithMany().HasForeignKey(x => x.CargadoPorId);
            e.HasOne(x => x.Contrato).WithMany(c => c.Documentos).HasForeignKey(x => x.ContratoId);
        });

        mb.Entity<PlantillaContrato>(e =>
        {
            e.Property(x => x.Nombre).HasMaxLength(150).IsRequired();
            e.Property(x => x.Contenido).IsRequired();
        });

        mb.Entity<Contrato>(e =>
        {
            e.Property(x => x.Folio).HasMaxLength(30).IsRequired();
            e.Property(x => x.Observaciones).HasMaxLength(500);
            e.HasIndex(x => x.Folio).IsUnique();
            e.HasIndex(x => new { x.EmpleadoId, x.FechaVencimiento });
            e.HasOne(x => x.Empleado).WithMany(x => x.Contratos).HasForeignKey(x => x.EmpleadoId);
            e.HasOne(x => x.Plantilla).WithMany().HasForeignKey(x => x.PlantillaId);
            e.HasOne(x => x.CreadoPor).WithMany().HasForeignKey(x => x.CreadoPorId);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_Contrato_Fechas", "[FechaVencimiento] IS NULL OR [FechaVencimiento] >= [FechaInicio]");
                t.HasCheckConstraint("CK_Contrato_Salario", "[Salario] >= 0");
            });
        });

        mb.Entity<MovimientoLaboral>(e =>
        {
            e.Property(x => x.Motivo).HasMaxLength(200);
            e.Property(x => x.Observaciones).HasMaxLength(500);
            e.HasIndex(x => new { x.Fecha, x.Tipo });
            e.HasOne(x => x.Empleado).WithMany(x => x.Movimientos).HasForeignKey(x => x.EmpleadoId);
            e.HasOne(x => x.Puesto).WithMany().HasForeignKey(x => x.PuestoId);
            e.HasOne(x => x.Departamento).WithMany().HasForeignKey(x => x.DepartamentoId);
            e.HasOne(x => x.RegistradoPor).WithMany().HasForeignKey(x => x.RegistradoPorId);
        });

        mb.Entity<Notificacion>(e =>
        {
            e.Property(x => x.Titulo).HasMaxLength(150).IsRequired();
            e.Property(x => x.Mensaje).HasMaxLength(500).IsRequired();
            e.Property(x => x.Tipo).HasMaxLength(20).IsRequired();
            e.Property(x => x.Enlace).HasMaxLength(200);
            e.HasIndex(x => new { x.UsuarioId, x.Leida, x.Fecha });
            e.HasOne(x => x.Usuario).WithMany().HasForeignKey(x => x.UsuarioId).OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<HistorialAuditoria>(e =>
        {
            e.Property(x => x.UsuarioEmail).HasMaxLength(150);
            e.Property(x => x.Accion).HasMaxLength(80).IsRequired();
            e.Property(x => x.Entidad).HasMaxLength(80).IsRequired();
            e.Property(x => x.EntidadId).HasMaxLength(50);
            e.Property(x => x.Detalle).HasMaxLength(1000);
            e.Property(x => x.DireccionIp).HasMaxLength(60);
            e.HasIndex(x => x.Fecha);
            e.HasOne(x => x.Usuario).WithMany().HasForeignKey(x => x.UsuarioId);
        });
    }
}
