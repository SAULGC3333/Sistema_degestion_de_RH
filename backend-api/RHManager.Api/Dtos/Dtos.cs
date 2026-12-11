using System.ComponentModel.DataAnnotations;
using RHManager.Api.Domain;

namespace RHManager.Api.Dtos;

// ---------- Autenticación ----------
public class LoginDto
{
    [Required(ErrorMessage = "El correo electrónico es obligatorio.")]
    [EmailAddress(ErrorMessage = "El correo electrónico no es válido.")]
    public string Email { get; set; } = "";

    [Required(ErrorMessage = "La contraseña es obligatoria.")]
    public string Password { get; set; } = "";
}

public record UsuarioSesionDto(int Id, string Email, string NombreCompleto, string Rol, int? EmpleadoId, string[] Permisos);
public record LoginRespuestaDto(string Token, DateTime Expira, UsuarioSesionDto Usuario);

public class CambiarPasswordDto
{
    [Required(ErrorMessage = "La contraseña actual es obligatoria.")]
    public string PasswordActual { get; set; } = "";

    [Required(ErrorMessage = "La nueva contraseña es obligatoria.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "La nueva contraseña debe tener al menos 8 caracteres.")]
    public string PasswordNueva { get; set; } = "";
}

// ---------- Empleados ----------
public class EmpleadoGuardarDto : IValidatableObject
{
    [RegularExpression(@"^[A-Za-z0-9\-]{3,20}$", ErrorMessage = "El número de empleado solo admite letras, números y guiones (3 a 20 caracteres).")]
    public string? NumeroEmpleado { get; set; }

    [Required(ErrorMessage = "El nombre es obligatorio.")]
    [StringLength(100, ErrorMessage = "El nombre no puede exceder 100 caracteres.")]
    public string Nombres { get; set; } = "";

    [Required(ErrorMessage = "El apellido paterno es obligatorio.")]
    [StringLength(60)]
    public string ApellidoPaterno { get; set; } = "";

    [StringLength(60)]
    public string? ApellidoMaterno { get; set; }

    [Required(ErrorMessage = "La CURP es obligatoria.")]
    [RegularExpression(@"^[A-Za-z]{4}\d{6}[HhMm][A-Za-z]{2}[A-Za-z]{3}[A-Za-z0-9]\d$", ErrorMessage = "La CURP debe tener 18 caracteres con el formato oficial.")]
    public string Curp { get; set; } = "";

    [Required(ErrorMessage = "El RFC es obligatorio.")]
    [RegularExpression(@"^[A-Za-zÑñ&]{3,4}\d{6}[A-Za-z0-9]{3}$", ErrorMessage = "El RFC debe tener 12 o 13 caracteres con el formato oficial.")]
    public string Rfc { get; set; } = "";

    [Required(ErrorMessage = "El NSS es obligatorio.")]
    [RegularExpression(@"^\d{11}$", ErrorMessage = "El NSS debe contener exactamente 11 dígitos.")]
    public string Nss { get; set; } = "";

    [Required(ErrorMessage = "La fecha de nacimiento es obligatoria.")]
    public DateOnly? FechaNacimiento { get; set; }

    [Required(ErrorMessage = "El teléfono es obligatorio.")]
    [RegularExpression(@"^\+?[\d\s\-()]{10,18}$", ErrorMessage = "El teléfono debe tener al menos 10 dígitos.")]
    public string Telefono { get; set; } = "";

    [Required(ErrorMessage = "El correo electrónico es obligatorio.")]
    [EmailAddress(ErrorMessage = "El correo electrónico no es válido.")]
    [StringLength(150)]
    public string Correo { get; set; } = "";

    [Required(ErrorMessage = "El domicilio es obligatorio.")]
    [StringLength(300)]
    public string Domicilio { get; set; } = "";

    [Required(ErrorMessage = "La fecha de ingreso es obligatoria.")]
    public DateOnly? FechaIngreso { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un departamento.")]
    public int DepartamentoId { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un puesto.")]
    public int PuestoId { get; set; }

    [Required(ErrorMessage = "El tipo de contrato es obligatorio.")]
    public TipoContrato? TipoContrato { get; set; }

    [Range(typeof(decimal), "0.01", "9999999", ErrorMessage = "El salario debe ser mayor que cero.")]
    public decimal Salario { get; set; }

    [Required(ErrorMessage = "El nombre del contacto de emergencia es obligatorio.")]
    [StringLength(150)]
    public string ContactoEmergenciaNombre { get; set; } = "";

    [Required(ErrorMessage = "El teléfono del contacto de emergencia es obligatorio.")]
    [RegularExpression(@"^\+?[\d\s\-()]{10,18}$", ErrorMessage = "El teléfono del contacto de emergencia no es válido.")]
    public string ContactoEmergenciaTelefono { get; set; } = "";

    [StringLength(50)]
    public string? ContactoEmergenciaParentesco { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext ctx)
    {
        var hoy = DateOnly.FromDateTime(DateTime.Today);
        if (FechaNacimiento is { } fn)
        {
            if (fn > hoy.AddYears(-16)) yield return new ValidationResult("El empleado debe tener al menos 16 años.", [nameof(FechaNacimiento)]);
            if (fn < hoy.AddYears(-100)) yield return new ValidationResult("La fecha de nacimiento no es válida.", [nameof(FechaNacimiento)]);
        }
        if (FechaIngreso is { } fi && fi > hoy.AddYears(1))
            yield return new ValidationResult("La fecha de ingreso no puede ser mayor a un año a futuro.", [nameof(FechaIngreso)]);
    }
}

public record EmpleadoListaDto(
    int Id, string NumeroEmpleado, string NombreCompleto, string Correo, string Telefono,
    int DepartamentoId, string Departamento, int PuestoId, string Puesto,
    TipoContrato TipoContrato, string TipoContratoEtiqueta, EstadoLaboral Estado, DateOnly FechaIngreso);

public record EmpleadoDetalleDto(
    int Id, string NumeroEmpleado, string Nombres, string ApellidoPaterno, string? ApellidoMaterno, string NombreCompleto,
    string Curp, string Rfc, string Nss, DateOnly FechaNacimiento, string Telefono, string Correo, string Domicilio,
    DateOnly FechaIngreso, DateOnly? FechaBaja, int DepartamentoId, string Departamento, int PuestoId, string Puesto,
    TipoContrato TipoContrato, string TipoContratoEtiqueta, decimal Salario, EstadoLaboral Estado,
    string ContactoEmergenciaNombre, string ContactoEmergenciaTelefono, string? ContactoEmergenciaParentesco,
    bool EsResponsableDeArea, int? ExpedienteId);

public class BajaDto
{
    public DateOnly? Fecha { get; set; }

    [Required(ErrorMessage = "El motivo de la baja es obligatorio.")]
    [StringLength(200)]
    public string Motivo { get; set; } = "";

    [StringLength(500)]
    public string? Observaciones { get; set; }
}

public class ReactivarDto
{
    public DateOnly? Fecha { get; set; }
    public int? DepartamentoId { get; set; }
    public int? PuestoId { get; set; }
    public TipoContrato? TipoContrato { get; set; }
    [Range(typeof(decimal), "0.01", "9999999", ErrorMessage = "El salario debe ser mayor que cero.")]
    public decimal? Salario { get; set; }
    [StringLength(500)]
    public string? Observaciones { get; set; }
}

// ---------- Catálogos ----------
public class DepartamentoGuardarDto
{
    [Required(ErrorMessage = "El nombre del departamento es obligatorio.")]
    [StringLength(100)]
    public string Nombre { get; set; } = "";
    [StringLength(300)]
    public string? Descripcion { get; set; }
    public int? ResponsableId { get; set; }
    public bool Activo { get; set; } = true;
}

public record DepartamentoDto(int Id, string Nombre, string? Descripcion, bool Activo, int? ResponsableId,
    string? Responsable, int TotalEmpleados, int TotalPuestos);

public class PuestoGuardarDto : IValidatableObject
{
    [Required(ErrorMessage = "El nombre del puesto es obligatorio.")]
    [StringLength(100)]
    public string Nombre { get; set; } = "";
    [StringLength(300)]
    public string? Descripcion { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un departamento.")]
    public int DepartamentoId { get; set; }
    [Range(typeof(decimal), "0", "9999999", ErrorMessage = "El salario mínimo no es válido.")]
    public decimal SalarioMinimo { get; set; }
    [Range(typeof(decimal), "0", "9999999", ErrorMessage = "El salario máximo no es válido.")]
    public decimal SalarioMaximo { get; set; }
    public bool Activo { get; set; } = true;

    public IEnumerable<ValidationResult> Validate(ValidationContext ctx)
    {
        if (SalarioMaximo < SalarioMinimo)
            yield return new ValidationResult("El salario máximo no puede ser menor al mínimo.", [nameof(SalarioMaximo)]);
    }
}

public record PuestoDto(int Id, string Nombre, string? Descripcion, int DepartamentoId, string Departamento,
    decimal SalarioMinimo, decimal SalarioMaximo, bool Activo, int TotalEmpleados);

// ---------- Documentos ----------
public record DocumentoDto(int Id, int EmpleadoId, TipoDocumento Tipo, string TipoEtiqueta, string NombreArchivo,
    string ContentType, long TamanoBytes, DateTime FechaCarga, string? CargadoPor, EstadoValidacion Estado,
    string EstadoEtiqueta, string? Observaciones, bool VisibleParaEmpleado, int? ContratoId);

public record ExpedienteDto(int? ExpedienteId, int EmpleadoId, string NombreEmpleado, IReadOnlyList<DocumentoDto> Documentos,
    IReadOnlyList<string> DocumentosFaltantes);

public class ValidarDocumentoDto
{
    [Required] public EstadoValidacion Estado { get; set; }
    [StringLength(500)] public string? Observaciones { get; set; }
    public bool? VisibleParaEmpleado { get; set; }
}

// ---------- Contratos ----------
public class ContratoGuardarDto : IValidatableObject
{
    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un empleado.")]
    public int EmpleadoId { get; set; }
    [Required(ErrorMessage = "El tipo de contrato es obligatorio.")]
    public TipoContrato? Tipo { get; set; }
    [Required(ErrorMessage = "La fecha de inicio es obligatoria.")]
    public DateOnly? FechaInicio { get; set; }
    public DateOnly? FechaVencimiento { get; set; }
    [Range(typeof(decimal), "0.01", "9999999", ErrorMessage = "El salario debe ser mayor que cero.")]
    public decimal Salario { get; set; }
    public int? PlantillaId { get; set; }
    [StringLength(500)] public string? Observaciones { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext ctx)
    {
        if (FechaInicio is { } i && FechaVencimiento is { } v && v < i)
            yield return new ValidationResult("La fecha de vencimiento no puede ser anterior al inicio.", [nameof(FechaVencimiento)]);
        if (Tipo is TipoContrato.TiempoDeterminado or TipoContrato.ObraDeterminada or TipoContrato.PeriodoDePrueba or TipoContrato.Capacitacion
            && FechaVencimiento is null)
            yield return new ValidationResult("Este tipo de contrato requiere fecha de vencimiento.", [nameof(FechaVencimiento)]);
    }
}

public record ContratoDto(int Id, string Folio, int EmpleadoId, string NumeroEmpleado, string Empleado, string Departamento,
    TipoContrato Tipo, string TipoEtiqueta, DateOnly FechaInicio, DateOnly? FechaVencimiento, decimal Salario,
    string Estado, int? DiasParaVencer, bool Cancelado, string? Observaciones, int? PlantillaId, bool TienePdf);

public class PlantillaGuardarDto
{
    [Required(ErrorMessage = "El nombre de la plantilla es obligatorio.")]
    [StringLength(150)] public string Nombre { get; set; } = "";
    [Required] public TipoContrato? TipoContrato { get; set; }
    [Required(ErrorMessage = "El contenido de la plantilla es obligatorio.")]
    [StringLength(20000)] public string Contenido { get; set; } = "";
    public bool EsDemostracion { get; set; } = true;
    public bool Activa { get; set; } = true;
}

public record PlantillaDto(int Id, string Nombre, TipoContrato TipoContrato, string TipoEtiqueta, string Contenido,
    bool EsDemostracion, bool Activa, DateTime ActualizadaEn);

// ---------- Movimientos ----------
public class AltaDto : IValidatableObject
{
    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un empleado.")]
    public int EmpleadoId { get; set; }
    [Required(ErrorMessage = "La fecha de ingreso es obligatoria.")]
    public DateOnly? Fecha { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un departamento.")]
    public int DepartamentoId { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un puesto.")]
    public int PuestoId { get; set; }
    [Required(ErrorMessage = "El tipo de contrato es obligatorio.")]
    public TipoContrato? TipoContrato { get; set; }
    [Range(typeof(decimal), "0.01", "9999999", ErrorMessage = "El salario debe ser mayor que cero.")]
    public decimal Salario { get; set; }
    [StringLength(500)] public string? Observaciones { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext ctx)
    {
        if (Fecha is { } f && f > DateOnly.FromDateTime(DateTime.Today).AddYears(1))
            yield return new ValidationResult("La fecha de ingreso no puede ser mayor a un año a futuro.", [nameof(Fecha)]);
    }
}

public class BajaMovimientoDto
{
    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un empleado.")]
    public int EmpleadoId { get; set; }
    [Required(ErrorMessage = "La fecha de baja es obligatoria.")]
    public DateOnly? Fecha { get; set; }
    [Required(ErrorMessage = "El motivo de la baja es obligatorio.")]
    [StringLength(200)] public string Motivo { get; set; } = "";
    [StringLength(500)] public string? Observaciones { get; set; }
}

public record MovimientoDto(int Id, int EmpleadoId, string NumeroEmpleado, string Empleado, TipoMovimiento Tipo, string TipoEtiqueta,
    DateOnly Fecha, string? Departamento, string? Puesto, string? TipoContratoEtiqueta, decimal? Salario, string? Motivo,
    string? Observaciones, string? RegistradoPor);

// ---------- Usuarios ----------
public class UsuarioGuardarDto
{
    [Required(ErrorMessage = "El correo electrónico es obligatorio.")]
    [EmailAddress(ErrorMessage = "El correo electrónico no es válido.")]
    [StringLength(150)] public string Email { get; set; } = "";
    [Required(ErrorMessage = "El nombre es obligatorio.")]
    [StringLength(150)] public string NombreCompleto { get; set; } = "";
    [Range(1, int.MaxValue, ErrorMessage = "Seleccione un rol.")]
    public int RolId { get; set; }
    public int? EmpleadoId { get; set; }
    public bool Activo { get; set; } = true;
    [StringLength(100, MinimumLength = 8, ErrorMessage = "La contraseña debe tener al menos 8 caracteres.")]
    public string? Password { get; set; }
}

public record UsuarioDto(int Id, string Email, string NombreCompleto, int RolId, string Rol, int? EmpleadoId,
    string? Empleado, bool Activo, DateTime? UltimoAcceso);

public record RolDto(int Id, string Nombre, string Descripcion, string[] Permisos);
public record PermisoDto(int Id, string Clave, string Descripcion);

public class RolPermisosDto
{
    [Required] public string[] Permisos { get; set; } = [];
}

public record NotificacionDto(int Id, string Titulo, string Mensaje, string Tipo, bool Leida, DateTime Fecha, string? Enlace);
public record AuditoriaDto(long Id, string UsuarioEmail, string Accion, string Entidad, string? EntidadId, string? Detalle, DateTime Fecha);
