namespace RHManager.Api.Domain;

public static class Roles
{
    public const string Administrador = "Administrador";
    public const string RecursosHumanos = "Recursos Humanos";
    public const string Empleado = "Empleado";

    public const string AdminYRh = Administrador + "," + RecursosHumanos;
}

/// <summary>Claves de permisos. Cada clave es también el nombre de una política de autorización.</summary>
public static class Permisos
{
    public const string DashboardVer = "dashboard.ver";
    public const string EmpleadosVer = "empleados.ver";
    public const string EmpleadosGestionar = "empleados.gestionar";
    public const string ExpedientesVer = "expedientes.ver";
    public const string ExpedientesGestionar = "expedientes.gestionar";
    public const string ContratosVer = "contratos.ver";
    public const string ContratosGestionar = "contratos.gestionar";
    public const string MovimientosGestionar = "movimientos.gestionar";
    public const string CatalogosGestionar = "catalogos.gestionar";
    public const string ReportesGenerar = "reportes.generar";
    public const string UsuariosGestionar = "usuarios.gestionar";
    public const string AuditoriaVer = "auditoria.ver";

    public static readonly (string Clave, string Descripcion)[] Todos =
    [
        (DashboardVer, "Consultar el panel de indicadores de Recursos Humanos"),
        (EmpleadosVer, "Consultar la información de todos los empleados"),
        (EmpleadosGestionar, "Registrar, editar, desactivar y reactivar empleados"),
        (ExpedientesVer, "Consultar los expedientes y documentos de todos los empleados"),
        (ExpedientesGestionar, "Cargar, validar y eliminar documentos de expedientes"),
        (ContratosVer, "Consultar los contratos de todos los empleados"),
        (ContratosGestionar, "Registrar contratos, editar plantillas y generar PDF"),
        (MovimientosGestionar, "Registrar altas y bajas de personal"),
        (CatalogosGestionar, "Administrar departamentos y puestos"),
        (ReportesGenerar, "Generar y exportar reportes"),
        (UsuariosGestionar, "Administrar usuarios, roles y permisos"),
        (AuditoriaVer, "Consultar el historial de auditoría"),
    ];

    public static readonly string[] ParaRh =
    [
        DashboardVer, EmpleadosVer, EmpleadosGestionar, ExpedientesVer, ExpedientesGestionar,
        ContratosVer, ContratosGestionar, MovimientosGestionar, ReportesGenerar,
    ];
}

public enum TipoContrato
{
    Indeterminado,
    TiempoDeterminado,
    ObraDeterminada,
    PeriodoDePrueba,
    Capacitacion,
    Honorarios,
}

public enum EstadoLaboral { Activo, Inactivo }

public enum TipoDocumento
{
    IdentificacionOficial,
    Curp,
    Rfc,
    NumeroSeguroSocial,
    ComprobanteDomicilio,
    ActaNacimiento,
    ComprobanteEstudios,
    ContratoLaboral,
    Adicional,
}

public enum EstadoValidacion { Pendiente, Validado, Rechazado }

public enum TipoMovimiento { Alta, Baja }

public class Rol
{
    public int Id { get; set; }
    public string Nombre { get; set; } = "";
    public string Descripcion { get; set; } = "";
    public List<RolPermiso> Permisos { get; set; } = [];
}

public class Permiso
{
    public int Id { get; set; }
    public string Clave { get; set; } = "";
    public string Descripcion { get; set; } = "";
}

public class RolPermiso
{
    public int RolId { get; set; }
    public Rol Rol { get; set; } = null!;
    public int PermisoId { get; set; }
    public Permiso Permiso { get; set; } = null!;
}

public class Usuario
{
    public int Id { get; set; }
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string NombreCompleto { get; set; } = "";
    public int RolId { get; set; }
    public Rol Rol { get; set; } = null!;
    public int? EmpleadoId { get; set; }
    public Empleado? Empleado { get; set; }
    public bool Activo { get; set; } = true;
    public DateTime CreadoEn { get; set; } = DateTime.UtcNow;
    public DateTime? UltimoAcceso { get; set; }
    public int IntentosFallidos { get; set; }
    public DateTime? BloqueadoHasta { get; set; }
}

public class Departamento
{
    public int Id { get; set; }
    public string Nombre { get; set; } = "";
    public string? Descripcion { get; set; }
    public bool Activo { get; set; } = true;
    public int? ResponsableId { get; set; }
    public Empleado? Responsable { get; set; }
    public List<Puesto> Puestos { get; set; } = [];
    public List<Empleado> Empleados { get; set; } = [];
}

public class Puesto
{
    public int Id { get; set; }
    public string Nombre { get; set; } = "";
    public string? Descripcion { get; set; }
    public int DepartamentoId { get; set; }
    public Departamento Departamento { get; set; } = null!;
    public decimal SalarioMinimo { get; set; }
    public decimal SalarioMaximo { get; set; }
    public bool Activo { get; set; } = true;
}

public class Empleado
{
    public int Id { get; set; }
    public string NumeroEmpleado { get; set; } = "";
    public string Nombres { get; set; } = "";
    public string ApellidoPaterno { get; set; } = "";
    public string? ApellidoMaterno { get; set; }
    public string Curp { get; set; } = "";
    public string Rfc { get; set; } = "";
    public string Nss { get; set; } = "";
    public DateOnly FechaNacimiento { get; set; }
    public string Telefono { get; set; } = "";
    public string Correo { get; set; } = "";
    public string Domicilio { get; set; } = "";
    public DateOnly FechaIngreso { get; set; }
    public DateOnly? FechaBaja { get; set; }
    public int DepartamentoId { get; set; }
    public Departamento Departamento { get; set; } = null!;
    public int PuestoId { get; set; }
    public Puesto Puesto { get; set; } = null!;
    public TipoContrato TipoContrato { get; set; }
    public decimal Salario { get; set; }
    public EstadoLaboral Estado { get; set; } = EstadoLaboral.Activo;
    public string ContactoEmergenciaNombre { get; set; } = "";
    public string ContactoEmergenciaTelefono { get; set; } = "";
    public string? ContactoEmergenciaParentesco { get; set; }
    public DateTime CreadoEn { get; set; } = DateTime.UtcNow;
    public DateTime? ActualizadoEn { get; set; }

    public Expediente? Expediente { get; set; }
    public List<Contrato> Contratos { get; set; } = [];
    public List<MovimientoLaboral> Movimientos { get; set; } = [];

    public string NombreCompleto =>
        string.Join(' ', new[] { Nombres, ApellidoPaterno, ApellidoMaterno }.Where(s => !string.IsNullOrWhiteSpace(s)));
}

public class Expediente
{
    public int Id { get; set; }
    public int EmpleadoId { get; set; }
    public Empleado Empleado { get; set; } = null!;
    public DateTime FechaApertura { get; set; } = DateTime.UtcNow;
    public string? Observaciones { get; set; }
    public List<Documento> Documentos { get; set; } = [];
}

public class Documento
{
    public int Id { get; set; }
    public int ExpedienteId { get; set; }
    public Expediente Expediente { get; set; } = null!;
    public TipoDocumento Tipo { get; set; }
    public string NombreArchivo { get; set; } = "";
    /// <summary>Ruta relativa dentro del almacenamiento. Nunca se expone al cliente.</summary>
    public string RutaAlmacenada { get; set; } = "";
    public string ContentType { get; set; } = "";
    public long TamanoBytes { get; set; }
    public DateTime FechaCarga { get; set; } = DateTime.UtcNow;
    public int? CargadoPorId { get; set; }
    public Usuario? CargadoPor { get; set; }
    public EstadoValidacion Estado { get; set; } = EstadoValidacion.Pendiente;
    public string? Observaciones { get; set; }
    /// <summary>Si es verdadero, el empleado dueño del expediente puede consultarlo y descargarlo.</summary>
    public bool VisibleParaEmpleado { get; set; } = true;
    public int? ContratoId { get; set; }
    public Contrato? Contrato { get; set; }
}

public class PlantillaContrato
{
    public int Id { get; set; }
    public string Nombre { get; set; } = "";
    public TipoContrato TipoContrato { get; set; }
    /// <summary>Texto con marcadores {{Empleado.NombreCompleto}}, {{Contrato.FechaInicio}}, etc.</summary>
    public string Contenido { get; set; } = "";
    public bool EsDemostracion { get; set; } = true;
    public bool Activa { get; set; } = true;
    public DateTime ActualizadaEn { get; set; } = DateTime.UtcNow;
}

public class Contrato
{
    public int Id { get; set; }
    public string Folio { get; set; } = "";
    public int EmpleadoId { get; set; }
    public Empleado Empleado { get; set; } = null!;
    public TipoContrato Tipo { get; set; }
    public DateOnly FechaInicio { get; set; }
    public DateOnly? FechaVencimiento { get; set; }
    public decimal Salario { get; set; }
    public bool Cancelado { get; set; }
    public string? Observaciones { get; set; }
    public int? PlantillaId { get; set; }
    public PlantillaContrato? Plantilla { get; set; }
    public DateTime CreadoEn { get; set; } = DateTime.UtcNow;
    public int? CreadoPorId { get; set; }
    public Usuario? CreadoPor { get; set; }
    public List<Documento> Documentos { get; set; } = [];
}

public class MovimientoLaboral
{
    public int Id { get; set; }
    public int EmpleadoId { get; set; }
    public Empleado Empleado { get; set; } = null!;
    public TipoMovimiento Tipo { get; set; }
    public DateOnly Fecha { get; set; }
    public int? PuestoId { get; set; }
    public Puesto? Puesto { get; set; }
    public int? DepartamentoId { get; set; }
    public Departamento? Departamento { get; set; }
    public TipoContrato? TipoContrato { get; set; }
    public decimal? Salario { get; set; }
    public string? Motivo { get; set; }
    public string? Observaciones { get; set; }
    public int? RegistradoPorId { get; set; }
    public Usuario? RegistradoPor { get; set; }
    public DateTime CreadoEn { get; set; } = DateTime.UtcNow;
}

public class Notificacion
{
    public int Id { get; set; }
    public int UsuarioId { get; set; }
    public Usuario Usuario { get; set; } = null!;
    public string Titulo { get; set; } = "";
    public string Mensaje { get; set; } = "";
    /// <summary>info | advertencia | exito</summary>
    public string Tipo { get; set; } = "info";
    public bool Leida { get; set; }
    public DateTime Fecha { get; set; } = DateTime.UtcNow;
    public string? Enlace { get; set; }
}

public class HistorialAuditoria
{
    public long Id { get; set; }
    public int? UsuarioId { get; set; }
    public Usuario? Usuario { get; set; }
    public string UsuarioEmail { get; set; } = "";
    public string Accion { get; set; } = "";
    public string Entidad { get; set; } = "";
    public string? EntidadId { get; set; }
    public string? Detalle { get; set; }
    public string? DireccionIp { get; set; }
    public DateTime Fecha { get; set; } = DateTime.UtcNow;
}
