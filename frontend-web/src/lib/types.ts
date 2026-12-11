export type Rol = 'Administrador' | 'Recursos Humanos' | 'Empleado'
export type TipoContrato = 'Indeterminado' | 'TiempoDeterminado' | 'ObraDeterminada' | 'PeriodoDePrueba' | 'Capacitacion' | 'Honorarios'
export type EstadoLaboral = 'Activo' | 'Inactivo'
export type EstadoValidacion = 'Pendiente' | 'Validado' | 'Rechazado'
export type TipoDocumento =
  | 'IdentificacionOficial' | 'Curp' | 'Rfc' | 'NumeroSeguroSocial' | 'ComprobanteDomicilio'
  | 'ActaNacimiento' | 'ComprobanteEstudios' | 'ContratoLaboral' | 'Adicional'

export interface Sesion {
  id: number
  email: string
  nombreCompleto: string
  rol: Rol
  empleadoId: number | null
  permisos: string[]
}

export interface Pagina<T> { elementos: T[]; total: number; pagina: number; tamanoPagina: number }
export interface Opcion { valor: string; etiqueta: string }
export interface Catalogos {
  tiposContrato: Opcion[]
  tiposDocumento: Opcion[]
  estadosValidacion: Opcion[]
  estadosLaborales: Opcion[]
  documentosRequeridos: Opcion[]
}

export interface EmpleadoLista {
  id: number; numeroEmpleado: string; nombreCompleto: string; correo: string; telefono: string
  departamentoId: number; departamento: string; puestoId: number; puesto: string
  tipoContrato: TipoContrato; tipoContratoEtiqueta: string; estado: EstadoLaboral; fechaIngreso: string
}

export interface EmpleadoDetalle {
  id: number; numeroEmpleado: string; nombres: string; apellidoPaterno: string; apellidoMaterno: string | null
  nombreCompleto: string; curp: string; rfc: string; nss: string; fechaNacimiento: string; telefono: string
  correo: string; domicilio: string; fechaIngreso: string; fechaBaja: string | null
  departamentoId: number; departamento: string; puestoId: number; puesto: string
  tipoContrato: TipoContrato; tipoContratoEtiqueta: string; salario: number; estado: EstadoLaboral
  contactoEmergenciaNombre: string; contactoEmergenciaTelefono: string; contactoEmergenciaParentesco: string | null
  esResponsableDeArea: boolean; expedienteId: number | null
}

export interface Departamento {
  id: number; nombre: string; descripcion: string | null; activo: boolean; responsableId: number | null
  responsable: string | null; totalEmpleados: number; totalPuestos: number
}
export interface Puesto {
  id: number; nombre: string; descripcion: string | null; departamentoId: number; departamento: string
  salarioMinimo: number; salarioMaximo: number; activo: boolean; totalEmpleados: number
}

export interface Documento {
  id: number; empleadoId: number; tipo: TipoDocumento; tipoEtiqueta: string; nombreArchivo: string; contentType: string
  tamanoBytes: number; fechaCarga: string; cargadoPor: string | null; estado: EstadoValidacion; estadoEtiqueta: string
  observaciones: string | null; visibleParaEmpleado: boolean; contratoId: number | null
}
export interface Expediente { expedienteId: number | null; empleadoId: number; nombreEmpleado: string; documentos: Documento[]; documentosFaltantes: string[] }
export interface PendienteDocumentacion { empleadoId: number; numeroEmpleado: string; empleado: string; departamento: string; faltantes: string[] }

export interface Contrato {
  id: number; folio: string; empleadoId: number; numeroEmpleado: string; empleado: string; departamento: string
  tipo: TipoContrato; tipoEtiqueta: string; fechaInicio: string; fechaVencimiento: string | null; salario: number
  estado: 'Vigente' | 'Por vencer' | 'Vencido' | 'Cancelado'; diasParaVencer: number | null; cancelado: boolean
  observaciones: string | null; plantillaId: number | null; tienePdf: boolean
}
export interface Plantilla {
  id: number; nombre: string; tipoContrato: TipoContrato; tipoEtiqueta: string; contenido: string
  esDemostracion: boolean; activa: boolean; actualizadaEn: string
}

export interface Movimiento {
  id: number; empleadoId: number; numeroEmpleado: string; empleado: string; tipo: 'Alta' | 'Baja'; tipoEtiqueta: string
  fecha: string; departamento: string | null; puesto: string | null; tipoContratoEtiqueta: string | null
  salario: number | null; motivo: string | null; observaciones: string | null; registradoPor: string | null
}

export interface UsuarioAdmin {
  id: number; email: string; nombreCompleto: string; rolId: number; rol: string; empleadoId: number | null
  empleado: string | null; activo: boolean; ultimoAcceso: string | null
}
export interface RolInfo { id: number; nombre: string; descripcion: string; permisos: string[] }
export interface PermisoInfo { id: number; clave: string; descripcion: string }

export interface Notificacion { id: number; titulo: string; mensaje: string; tipo: string; leida: boolean; fecha: string; enlace: string | null }

export interface Dashboard {
  empleadosActivos: number; empleadosInactivos: number; nuevasContratacionesMes: number; bajasMes: number
  porDepartamento: { etiqueta: string; total: number }[]
  porTipoContrato: { etiqueta: string; total: number }[]
  altasBajasSeisMeses: { mes: string; altas: number; bajas: number }[]
  contratosPorVencer: Contrato[]
  totalDocumentacionPendiente: number
  documentacionPendiente: PendienteDocumentacion[]
  notificacionesNoLeidas: number
}

export interface TablaReporte { titulo: string; subtitulo: string; columnas: string[]; filas: string[][]; total: number }
