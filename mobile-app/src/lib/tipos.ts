export type Rol = 'Administrador' | 'Recursos Humanos' | 'Empleado'

export interface Sesion { id: number; email: string; nombreCompleto: string; rol: Rol; empleadoId: number | null; permisos: string[] }
export interface Pagina<T> { elementos: T[]; total: number; pagina: number; tamanoPagina: number }

export interface EmpleadoLista {
  id: number; numeroEmpleado: string; nombreCompleto: string; correo: string; telefono: string
  departamentoId: number; departamento: string; puesto: string; tipoContratoEtiqueta: string; estado: 'Activo' | 'Inactivo'; fechaIngreso: string
}
export interface EmpleadoDetalle extends EmpleadoLista {
  nombres: string; curp: string; rfc: string; nss: string; fechaNacimiento: string; domicilio: string; fechaBaja: string | null
  salario: number; contactoEmergenciaNombre: string; contactoEmergenciaTelefono: string; contactoEmergenciaParentesco: string | null
  esResponsableDeArea: boolean
}
export interface Departamento { id: number; nombre: string; activo: boolean }
export interface Documento {
  id: number; empleadoId: number; tipo: string; tipoEtiqueta: string; nombreArchivo: string; contentType: string; tamanoBytes: number
  fechaCarga: string; cargadoPor: string | null; estado: 'Pendiente' | 'Validado' | 'Rechazado'; estadoEtiqueta: string
  observaciones: string | null; visibleParaEmpleado: boolean; contratoId: number | null
}
export interface Expediente { expedienteId: number | null; empleadoId: number; nombreEmpleado: string; documentos: Documento[]; documentosFaltantes: string[] }
export interface Contrato {
  id: number; folio: string; empleadoId: number; empleado: string; tipoEtiqueta: string; fechaInicio: string; fechaVencimiento: string | null
  estado: 'Vigente' | 'Por vencer' | 'Vencido' | 'Cancelado'; diasParaVencer: number | null; cancelado: boolean; tienePdf: boolean
}
export interface Notificacion { id: number; titulo: string; mensaje: string; tipo: string; leida: boolean; fecha: string; enlace: string | null }
export interface Pendiente { empleadoId: number; numeroEmpleado: string; empleado: string; departamento: string; faltantes: string[] }
export interface Dashboard {
  empleadosActivos: number; empleadosInactivos: number; nuevasContratacionesMes: number; bajasMes: number
  contratosPorVencer: Contrato[]; totalDocumentacionPendiente: number; documentacionPendiente: Pendiente[]
}
export interface Opcion { valor: string; etiqueta: string }
