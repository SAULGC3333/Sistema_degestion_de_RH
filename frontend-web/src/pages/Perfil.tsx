import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { api, mensajeError } from '../lib/api'
import { useCarga } from '../lib/hooks'
import type { EmpleadoDetalle } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Campo, EncabezadoPagina, ErrorAlerta, Insignia, Spinner } from '../components/ui'
import { DatosEmpleado } from './EmpleadoDetalle'

export default function Perfil() {
  const { sesion } = useAuth()
  const { notificar } = useToast()
  const { datos, cargando, error } = useCarga(() => sesion?.empleadoId ? api.get<EmpleadoDetalle>('/api/empleados/mi-perfil').then(r => r.data) : Promise.resolve(null), [])
  const [f, setF] = useState({ actual: '', nueva: '', confirmar: '' })
  const [ocupado, setOcupado] = useState(false)

  const cambiar = async (e: FormEvent) => {
    e.preventDefault()
    if (f.nueva.length < 8) return notificar('error', 'La nueva contraseña debe tener al menos 8 caracteres.')
    if (f.nueva !== f.confirmar) return notificar('error', 'La confirmación no coincide con la nueva contraseña.')
    setOcupado(true)
    try { await api.post('/api/auth/cambiar-password', { passwordActual: f.actual, passwordNueva: f.nueva }); notificar('exito', 'Contraseña actualizada.'); setF({ actual: '', nueva: '', confirmar: '' }) }
    catch (err) { notificar('error', mensajeError(err)) } finally { setOcupado(false) }
  }

  return (
    <>
      <EncabezadoPagina titulo="Mi perfil" descripcion="Su información personal y de cuenta." />
      <section className="card mb-6 flex flex-wrap items-center gap-4 p-5">
        <div><p className="text-lg font-semibold text-slate-900">{sesion?.nombreCompleto}</p><p className="text-sm text-slate-500">{sesion?.email}</p></div>
        <Insignia tono="verde">{sesion?.rol}</Insignia>
      </section>
      {sesion?.empleadoId ? (cargando ? <Spinner /> : error || !datos ? <ErrorAlerta mensaje={error ?? 'Sin datos'} /> : <DatosEmpleado e={datos} />)
        : <div className="card p-5 text-sm text-slate-500">Su cuenta no está vinculada a un expediente de empleado.</div>}
      <form onSubmit={cambiar} className="card mt-6 max-w-xl space-y-4 p-5">
        <h2 className="font-semibold text-slate-900">Cambiar contraseña</h2>
        <Campo etiqueta="Contraseña actual"><input type="password" autoComplete="current-password" className="input" value={f.actual} onChange={e => setF({ ...f, actual: e.target.value })} /></Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 8 caracteres."><input type="password" autoComplete="new-password" className="input" value={f.nueva} onChange={e => setF({ ...f, nueva: e.target.value })} /></Campo>
          <Campo etiqueta="Confirmar contraseña"><input type="password" autoComplete="new-password" className="input" value={f.confirmar} onChange={e => setF({ ...f, confirmar: e.target.value })} /></Campo>
        </div>
        <button className="btn-primary" disabled={ocupado || !f.actual}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Actualizar contraseña</button>
      </form>
    </>
  )
}
