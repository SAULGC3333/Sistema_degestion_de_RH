import { useState } from 'react'
import { Loader2, Pencil, Plus, Save } from 'lucide-react'
import { api, mensajeError } from '../lib/api'
import { useCarga } from '../lib/hooks'
import { fechaHora } from '../lib/format'
import { reCorreo } from '../lib/validaciones'
import type { PermisoInfo, RolInfo, UsuarioAdmin } from '../lib/types'
import { useToast } from '../context/ToastContext'
import { Campo, EncabezadoPagina, ErrorAlerta, Insignia, Modal, SelectorEmpleado, Spinner } from '../components/ui'

export default function Usuarios() {
  const { notificar } = useToast()
  const [pestana, setPestana] = useState<'usuarios' | 'roles'>('usuarios')
  const usuarios = useCarga(() => api.get<UsuarioAdmin[]>('/api/usuarios').then(r => r.data), [])
  const roles = useCarga(() => api.get<RolInfo[]>('/api/roles').then(r => r.data), [])
  const permisos = useCarga(() => api.get<PermisoInfo[]>('/api/permisos').then(r => r.data), [])
  const [u, setU] = useState<(Partial<UsuarioAdmin> & { password?: string }) | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [edicion, setEdicion] = useState<Record<number, string[]>>({})

  const rolEmpleado = roles.datos?.find(r => r.nombre === 'Empleado')?.id

  const guardar = async () => {
    if (!u) return
    if (!reCorreo.test(u.email ?? '')) return notificar('error', 'Correo electrónico inválido.')
    if (!u.nombreCompleto?.trim()) return notificar('error', 'El nombre es obligatorio.')
    if (!u.rolId) return notificar('error', 'Seleccione un rol.')
    if (!u.id && (u.password ?? '').length < 8) return notificar('error', 'La contraseña debe tener al menos 8 caracteres.')
    if (u.password && u.password.length < 8) return notificar('error', 'La contraseña debe tener al menos 8 caracteres.')
    setOcupado(true)
    try {
      const cuerpo = { email: u.email, nombreCompleto: u.nombreCompleto, rolId: u.rolId, empleadoId: u.empleadoId ?? null, activo: u.activo ?? true, password: u.password || null }
      if (u.id) await api.put(`/api/usuarios/${u.id}`, cuerpo); else await api.post('/api/usuarios', cuerpo)
      notificar('exito', 'Usuario guardado.'); setU(null); void usuarios.recargar()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  const guardarPermisos = async (r: RolInfo) => {
    setOcupado(true)
    try { await api.put(`/api/roles/${r.id}/permisos`, { permisos: edicion[r.id] ?? r.permisos }); notificar('exito', `Permisos de «${r.nombre}» actualizados. Aplican en el siguiente inicio de sesión.`); setEdicion(p => { const n = { ...p }; delete n[r.id]; return n }); void roles.recargar() }
    catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  return (
    <>
      <EncabezadoPagina titulo="Administración de usuarios" descripcion="Cuentas de acceso, roles y permisos."
        acciones={pestana === 'usuarios' && <button className="btn-primary" onClick={() => setU({ activo: true })}><Plus className="h-4 w-4" />Nuevo usuario</button>} />
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {(['usuarios', 'roles'] as const).map(t => <button key={t} onClick={() => setPestana(t)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${pestana === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>{t === 'usuarios' ? 'Usuarios' : 'Roles y permisos'}</button>)}
      </div>

      {pestana === 'usuarios' ? (
        <div className="card overflow-hidden">{usuarios.cargando && !usuarios.datos ? <Spinner /> : usuarios.error ? <div className="p-4"><ErrorAlerta mensaje={usuarios.error} onReintentar={usuarios.recargar} /></div> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px]"><thead className="bg-slate-50"><tr><th className="th">Usuario</th><th className="th">Rol</th><th className="th">Empleado vinculado</th><th className="th">Último acceso</th><th className="th">Estado</th><th className="th text-right">Acciones</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{usuarios.datos?.map(x => (
              <tr key={x.id}><td className="td font-medium">{x.nombreCompleto}<div className="text-xs font-normal text-slate-400">{x.email}</div></td><td className="td"><Insignia tono={x.rol === 'Administrador' ? 'azul' : x.rol === 'Empleado' ? 'gris' : 'verde'}>{x.rol}</Insignia></td>
                <td className="td">{x.empleado ?? '—'}</td><td className="td">{fechaHora(x.ultimoAcceso)}</td><td className="td"><Insignia tono={x.activo ? 'verde' : 'rojo'}>{x.activo ? 'Activo' : 'Desactivado'}</Insignia></td>
                <td className="td text-right"><button className="btn-ghost" aria-label={`Editar ${x.email}`} onClick={() => setU({ ...x })}><Pencil className="h-4 w-4" /></button></td></tr>))}</tbody></table></div>)}</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">{roles.datos?.map(r => {
          const sel = edicion[r.id] ?? r.permisos; const esAdmin = r.nombre === 'Administrador'
          return (
            <div key={r.id} className="card flex flex-col p-5"><h3 className="font-semibold text-slate-900">{r.nombre}</h3><p className="mb-3 text-sm text-slate-500">{r.descripcion}</p>
              <ul className="flex-1 space-y-2">{permisos.datos?.map(p => (
                <li key={p.id}><label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-0.5 accent-emerald-600" disabled={esAdmin} checked={sel.includes(p.clave)}
                  onChange={e => setEdicion({ ...edicion, [r.id]: e.target.checked ? [...sel, p.clave] : sel.filter(c => c !== p.clave) })} /><span>{p.descripcion}<span className="block font-mono text-[11px] text-slate-400">{p.clave}</span></span></label></li>))}</ul>
              {esAdmin ? <p className="mt-4 text-xs text-slate-400">El rol Administrador siempre tiene acceso completo.</p>
                : <button className="btn-primary mt-4" disabled={!edicion[r.id] || ocupado} onClick={() => guardarPermisos(r)}>{ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar permisos</button>}
            </div>)})}</div>)}

      <Modal abierto={!!u} onCerrar={() => setU(null)} titulo={u?.id ? 'Editar usuario' : 'Nuevo usuario'}
        pie={<><button className="btn-secondary" onClick={() => setU(null)}>Cancelar</button><button className="btn-primary" onClick={guardar} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</button></>}>
        {u && <div className="space-y-4">
          <Campo etiqueta="Nombre completo" requerido><input className="input" maxLength={150} value={u.nombreCompleto ?? ''} onChange={e => setU({ ...u, nombreCompleto: e.target.value })} /></Campo>
          <Campo etiqueta="Correo electrónico" requerido><input type="email" className="input" value={u.email ?? ''} onChange={e => setU({ ...u, email: e.target.value })} /></Campo>
          <Campo etiqueta="Rol" requerido><select className="input" value={u.rolId ?? ''} onChange={e => setU({ ...u, rolId: Number(e.target.value) })}><option value="">Seleccione…</option>{roles.datos?.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}</select></Campo>
          <Campo etiqueta="Empleado vinculado" requerido={u.rolId === rolEmpleado} ayuda="Obligatorio para el rol Empleado."><SelectorEmpleado valor={u.empleadoId ?? null} etiquetaInicial={u.empleado ?? undefined} onCambio={id => setU({ ...u, empleadoId: id })} /></Campo>
          <Campo etiqueta={u.id ? 'Nueva contraseña' : 'Contraseña'} requerido={!u.id} ayuda={u.id ? 'Déjela vacía para conservar la actual. Mínimo 8 caracteres.' : 'Mínimo 8 caracteres.'}><input type="password" autoComplete="new-password" className="input" value={u.password ?? ''} onChange={e => setU({ ...u, password: e.target.value })} /></Campo>
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="accent-emerald-600" checked={u.activo ?? true} onChange={e => setU({ ...u, activo: e.target.checked })} />Cuenta activa</label>
        </div>}
      </Modal>
    </>
  )
}
