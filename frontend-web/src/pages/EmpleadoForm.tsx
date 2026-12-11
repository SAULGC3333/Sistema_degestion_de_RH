import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { api, mensajeError } from '../lib/api'
import { useCatalogos, useDepartamentos, usePuestos } from '../lib/catalogos'
import { hoyIso } from '../lib/format'
import { reCorreo, reCurp, reNss, reRfc, reTelefono } from '../lib/validaciones'
import type { EmpleadoDetalle } from '../lib/types'
import { useToast } from '../context/ToastContext'
import { Campo, EncabezadoPagina, ErrorAlerta, Spinner } from '../components/ui'

const vacio = {
  numeroEmpleado: '', nombres: '', apellidoPaterno: '', apellidoMaterno: '', curp: '', rfc: '', nss: '', fechaNacimiento: '',
  telefono: '', correo: '', domicilio: '', fechaIngreso: hoyIso(), departamentoId: '', puestoId: '', tipoContrato: 'Indeterminado',
  salario: '', contactoEmergenciaNombre: '', contactoEmergenciaTelefono: '', contactoEmergenciaParentesco: '',
}
type Form = typeof vacio

function validar(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {}
  if (!f.nombres.trim()) e.nombres = 'El nombre es obligatorio.'
  if (!f.apellidoPaterno.trim()) e.apellidoPaterno = 'El apellido paterno es obligatorio.'
  if (f.numeroEmpleado && !/^[A-Za-z0-9-]{3,20}$/.test(f.numeroEmpleado)) e.numeroEmpleado = 'Solo letras, números y guiones (3 a 20).'
  if (!reCurp.test(f.curp.toUpperCase())) e.curp = 'CURP inválida (18 caracteres, formato oficial).'
  if (!reRfc.test(f.rfc.toUpperCase())) e.rfc = 'RFC inválido (12 o 13 caracteres).'
  if (!reNss.test(f.nss)) e.nss = 'El NSS debe tener 11 dígitos.'
  if (!f.fechaNacimiento) e.fechaNacimiento = 'Ingrese la fecha de nacimiento.'
  else {
    const min = new Date(); min.setFullYear(min.getFullYear() - 16)
    if (new Date(f.fechaNacimiento) > min) e.fechaNacimiento = 'Debe tener al menos 16 años.'
  }
  if (!reTelefono.test(f.telefono)) e.telefono = 'Teléfono inválido (mínimo 10 dígitos).'
  if (!reCorreo.test(f.correo)) e.correo = 'Correo electrónico inválido.'
  if (!f.domicilio.trim()) e.domicilio = 'El domicilio es obligatorio.'
  if (!f.fechaIngreso) e.fechaIngreso = 'Ingrese la fecha de ingreso.'
  if (!f.departamentoId) e.departamentoId = 'Seleccione un departamento.'
  if (!f.puestoId) e.puestoId = 'Seleccione un puesto.'
  if (!(Number(f.salario) > 0)) e.salario = 'El salario debe ser mayor que cero.'
  if (!f.contactoEmergenciaNombre.trim()) e.contactoEmergenciaNombre = 'Ingrese el contacto de emergencia.'
  if (!reTelefono.test(f.contactoEmergenciaTelefono)) e.contactoEmergenciaTelefono = 'Teléfono inválido.'
  return e
}

export default function EmpleadoForm() {
  const { id } = useParams()
  const editando = !!id
  const nav = useNavigate()
  const { notificar } = useToast()
  const cat = useCatalogos()
  const deptos = useDepartamentos(true)
  const [f, setF] = useState<Form>(vacio)
  const [errores, setErrores] = useState<Partial<Record<keyof Form, string>>>({})
  const [cargando, setCargando] = useState(editando)
  const [errorCarga, setErrorCarga] = useState('')
  const [guardando, setGuardando] = useState(false)
  const puestos = usePuestos(f.departamentoId ? Number(f.departamentoId) : null)

  useEffect(() => {
    if (!id) return
    api.get<EmpleadoDetalle>(`/api/empleados/${id}`).then(r => {
      const e = r.data
      setF({ numeroEmpleado: e.numeroEmpleado, nombres: e.nombres, apellidoPaterno: e.apellidoPaterno, apellidoMaterno: e.apellidoMaterno ?? '', curp: e.curp, rfc: e.rfc, nss: e.nss,
        fechaNacimiento: e.fechaNacimiento, telefono: e.telefono, correo: e.correo, domicilio: e.domicilio, fechaIngreso: e.fechaIngreso, departamentoId: String(e.departamentoId),
        puestoId: String(e.puestoId), tipoContrato: e.tipoContrato, salario: String(e.salario), contactoEmergenciaNombre: e.contactoEmergenciaNombre,
        contactoEmergenciaTelefono: e.contactoEmergenciaTelefono, contactoEmergenciaParentesco: e.contactoEmergenciaParentesco ?? '' })
    }).catch(e => setErrorCarga(mensajeError(e))).finally(() => setCargando(false))
  }, [id])

  const cambiar = (k: keyof Form, v: string) => {
    setF(p => ({ ...p, [k]: v, ...(k === 'departamentoId' ? { puestoId: '' } : {}) }))
    if (errores[k]) setErrores(p => ({ ...p, [k]: undefined }))
  }

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    const e = validar(f)
    setErrores(e)
    if (Object.keys(e).length) { notificar('error', 'Revise los campos marcados en el formulario.'); return }
    setGuardando(true)
    try {
      const cuerpo = { ...f, numeroEmpleado: f.numeroEmpleado || null, apellidoMaterno: f.apellidoMaterno || null, contactoEmergenciaParentesco: f.contactoEmergenciaParentesco || null,
        curp: f.curp.toUpperCase(), rfc: f.rfc.toUpperCase(), departamentoId: Number(f.departamentoId), puestoId: Number(f.puestoId), salario: Number(f.salario) }
      const r = editando ? await api.put<EmpleadoDetalle>(`/api/empleados/${id}`, cuerpo) : await api.post<EmpleadoDetalle>('/api/empleados', cuerpo)
      notificar('exito', editando ? 'Empleado actualizado correctamente.' : `Empleado registrado con el número ${r.data.numeroEmpleado}.`)
      nav(`/empleados/${r.data.id}`)
    } catch (err) { notificar('error', mensajeError(err)) } finally { setGuardando(false) }
  }

  if (cargando) return <Spinner />
  if (errorCarga) return <ErrorAlerta mensaje={errorCarga} />

  const inp = (k: keyof Form, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className={`input ${errores[k] ? 'input-error' : ''}`} value={f[k]} onChange={e => cambiar(k, e.target.value)} {...props} />
  )

  return (
    <>
      <EncabezadoPagina titulo={editando ? 'Editar empleado' : 'Registro de empleado'} descripcion="Los campos marcados con * son obligatorios."
        acciones={<Link to={editando ? `/empleados/${id}` : '/empleados'} className="btn-secondary"><ArrowLeft className="h-4 w-4" />Volver</Link>} />
      <form onSubmit={enviar} noValidate className="space-y-6">
        <section className="card p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Datos personales</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <Campo etiqueta="Nombre(s)" requerido error={errores.nombres}>{inp('nombres', { maxLength: 100 })}</Campo>
            <Campo etiqueta="Apellido paterno" requerido error={errores.apellidoPaterno}>{inp('apellidoPaterno', { maxLength: 60 })}</Campo>
            <Campo etiqueta="Apellido materno">{inp('apellidoMaterno', { maxLength: 60 })}</Campo>
            <Campo etiqueta="CURP" requerido error={errores.curp}>{inp('curp', { maxLength: 18, className: `input uppercase ${errores.curp ? 'input-error' : ''}`, placeholder: 'AAAA000000HDFXXX00' })}</Campo>
            <Campo etiqueta="RFC" requerido error={errores.rfc}>{inp('rfc', { maxLength: 13, className: `input uppercase ${errores.rfc ? 'input-error' : ''}` })}</Campo>
            <Campo etiqueta="NSS (11 dígitos)" requerido error={errores.nss}>{inp('nss', { maxLength: 11, inputMode: 'numeric' })}</Campo>
            <Campo etiqueta="Fecha de nacimiento" requerido error={errores.fechaNacimiento}>{inp('fechaNacimiento', { type: 'date' })}</Campo>
            <Campo etiqueta="Teléfono" requerido error={errores.telefono}>{inp('telefono', { type: 'tel', placeholder: '55 1234 5678' })}</Campo>
            <Campo etiqueta="Correo electrónico" requerido error={errores.correo}>{inp('correo', { type: 'email' })}</Campo>
            <Campo etiqueta="Domicilio" requerido error={errores.domicilio} className="md:col-span-3">{inp('domicilio', { maxLength: 300, placeholder: 'Calle, número, colonia, municipio, estado y C.P.' })}</Campo>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Información laboral</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <Campo etiqueta="Número de empleado" error={errores.numeroEmpleado} ayuda="Déjelo vacío para asignarlo automáticamente.">{inp('numeroEmpleado', { maxLength: 20, disabled: editando && false })}</Campo>
            <Campo etiqueta="Fecha de ingreso" requerido error={errores.fechaIngreso}>{inp('fechaIngreso', { type: 'date' })}</Campo>
            <Campo etiqueta="Tipo de contrato" requerido>
              <select className="input" value={f.tipoContrato} onChange={e => cambiar('tipoContrato', e.target.value)}>{cat?.tiposContrato.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select>
            </Campo>
            <Campo etiqueta="Departamento" requerido error={errores.departamentoId}>
              <select className={`input ${errores.departamentoId ? 'input-error' : ''}`} value={f.departamentoId} onChange={e => cambiar('departamentoId', e.target.value)}>
                <option value="">Seleccione…</option>{deptos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}</select>
            </Campo>
            <Campo etiqueta="Puesto" requerido error={errores.puestoId}>
              <select className={`input ${errores.puestoId ? 'input-error' : ''}`} value={f.puestoId} onChange={e => cambiar('puestoId', e.target.value)} disabled={!f.departamentoId}>
                <option value="">{f.departamentoId ? 'Seleccione…' : 'Elija primero un departamento'}</option>{puestos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>
            </Campo>
            <Campo etiqueta="Salario mensual (MXN)" requerido error={errores.salario}>{inp('salario', { type: 'number', min: 0, step: '0.01' })}</Campo>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Contacto de emergencia</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <Campo etiqueta="Nombre completo" requerido error={errores.contactoEmergenciaNombre}>{inp('contactoEmergenciaNombre', { maxLength: 150 })}</Campo>
            <Campo etiqueta="Teléfono" requerido error={errores.contactoEmergenciaTelefono}>{inp('contactoEmergenciaTelefono', { type: 'tel' })}</Campo>
            <Campo etiqueta="Parentesco">{inp('contactoEmergenciaParentesco', { maxLength: 50, placeholder: 'Madre, cónyuge…' })}</Campo>
          </div>
        </section>

        <div className="flex justify-end gap-2">
          <Link to="/empleados" className="btn-secondary">Cancelar</Link>
          <button className="btn-primary" disabled={guardando}>{guardando && <Loader2 className="h-4 w-4 animate-spin" />}{editando ? 'Guardar cambios' : 'Registrar empleado'}</button>
        </div>
      </form>
    </>
  )
}
