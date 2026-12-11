import { useState } from 'react'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { api, mensajeError } from '../lib/api'
import { useCarga } from '../lib/hooks'
import { moneda } from '../lib/format'
import type { Departamento, Puesto } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Campo, EncabezadoPagina, ErrorAlerta, Insignia, Modal, SelectorEmpleado, Spinner } from '../components/ui'

export default function Catalogos() {
  const { puede } = useAuth()
  const { notificar } = useToast()
  const gestionar = puede('catalogos.gestionar')
  const [pestana, setPestana] = useState<'deptos' | 'puestos'>('deptos')
  const [filtroDepto, setFiltroDepto] = useState('')
  const deptos = useCarga(() => api.get<Departamento[]>('/api/departamentos').then(r => r.data), [])
  const puestos = useCarga(() => api.get<Puesto[]>('/api/puestos', { params: { departamentoId: filtroDepto || undefined } }).then(r => r.data), [filtroDepto])
  const [d, setD] = useState<Partial<Departamento> | null>(null)
  const [p, setP] = useState<Partial<Puesto> | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const guardarD = async () => {
    if (!d?.nombre?.trim()) return notificar('error', 'El nombre es obligatorio.')
    setOcupado(true)
    try {
      const cuerpo = { nombre: d.nombre, descripcion: d.descripcion || null, responsableId: d.responsableId ?? null, activo: d.activo ?? true }
      if (d.id) await api.put(`/api/departamentos/${d.id}`, cuerpo); else await api.post('/api/departamentos', cuerpo)
      notificar('exito', 'Departamento guardado.'); setD(null); void deptos.recargar()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }
  const guardarP = async () => {
    if (!p?.nombre?.trim() || !p.departamentoId) return notificar('error', 'Nombre y departamento son obligatorios.')
    if ((p.salarioMaximo ?? 0) < (p.salarioMinimo ?? 0)) return notificar('error', 'El salario máximo no puede ser menor al mínimo.')
    setOcupado(true)
    try {
      const cuerpo = { nombre: p.nombre, descripcion: p.descripcion || null, departamentoId: p.departamentoId, salarioMinimo: p.salarioMinimo ?? 0, salarioMaximo: p.salarioMaximo ?? 0, activo: p.activo ?? true }
      if (p.id) await api.put(`/api/puestos/${p.id}`, cuerpo); else await api.post('/api/puestos', cuerpo)
      notificar('exito', 'Puesto guardado.'); setP(null); void puestos.recargar(); void deptos.recargar()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  return (
    <>
      <EncabezadoPagina titulo="Departamentos y puestos" descripcion="Estructura organizacional de la empresa."
        acciones={gestionar && (pestana === 'deptos' ? <button className="btn-primary" onClick={() => setD({ activo: true })}><Plus className="h-4 w-4" />Nuevo departamento</button>
          : <button className="btn-primary" onClick={() => setP({ activo: true, salarioMinimo: 0, salarioMaximo: 0, departamentoId: filtroDepto ? Number(filtroDepto) : undefined })}><Plus className="h-4 w-4" />Nuevo puesto</button>)} />
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {(['deptos', 'puestos'] as const).map(t => <button key={t} onClick={() => setPestana(t)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${pestana === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>{t === 'deptos' ? 'Departamentos' : 'Puestos'}</button>)}
      </div>

      {pestana === 'deptos' ? (
        <div className="card overflow-hidden">{deptos.cargando && !deptos.datos ? <Spinner /> : deptos.error ? <div className="p-4"><ErrorAlerta mensaje={deptos.error} /></div> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px]"><thead className="bg-slate-50"><tr><th className="th">Departamento</th><th className="th">Responsable de área</th><th className="th">Empleados activos</th><th className="th">Puestos</th><th className="th">Estado</th>{gestionar && <th className="th text-right">Acciones</th>}</tr></thead>
            <tbody className="divide-y divide-slate-100">{deptos.datos?.map(x => (
              <tr key={x.id}><td className="td font-medium">{x.nombre}<div className="text-xs font-normal text-slate-400">{x.descripcion}</div></td><td className="td">{x.responsable ?? <span className="text-slate-400">Sin asignar</span>}</td><td className="td">{x.totalEmpleados}</td><td className="td">{x.totalPuestos}</td>
                <td className="td"><Insignia tono={x.activo ? 'verde' : 'gris'}>{x.activo ? 'Activo' : 'Inactivo'}</Insignia></td>
                {gestionar && <td className="td text-right"><button className="btn-ghost" aria-label={`Editar ${x.nombre}`} onClick={() => setD(x)}><Pencil className="h-4 w-4" /></button></td>}</tr>))}</tbody></table></div>)}</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 p-4"><select className="input max-w-xs" aria-label="Filtrar por departamento" value={filtroDepto} onChange={e => setFiltroDepto(e.target.value)}><option value="">Todos los departamentos</option>{deptos.datos?.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></div>
          {puestos.cargando && !puestos.datos ? <Spinner /> : puestos.error ? <div className="p-4"><ErrorAlerta mensaje={puestos.error} /></div> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[720px]"><thead className="bg-slate-50"><tr><th className="th">Puesto</th><th className="th">Departamento</th><th className="th">Rango salarial</th><th className="th">Ocupantes</th><th className="th">Estado</th>{gestionar && <th className="th text-right">Acciones</th>}</tr></thead>
              <tbody className="divide-y divide-slate-100">{puestos.datos?.map(x => (
                <tr key={x.id}><td className="td font-medium">{x.nombre}</td><td className="td">{x.departamento}</td><td className="td">{moneda(x.salarioMinimo)} – {moneda(x.salarioMaximo)}</td><td className="td">{x.totalEmpleados}</td>
                  <td className="td"><Insignia tono={x.activo ? 'verde' : 'gris'}>{x.activo ? 'Activo' : 'Inactivo'}</Insignia></td>
                  {gestionar && <td className="td text-right"><button className="btn-ghost" aria-label={`Editar ${x.nombre}`} onClick={() => setP(x)}><Pencil className="h-4 w-4" /></button></td>}</tr>))}</tbody></table></div>)}
        </div>)}

      <Modal abierto={!!d} onCerrar={() => setD(null)} titulo={d?.id ? 'Editar departamento' : 'Nuevo departamento'}
        pie={<><button className="btn-secondary" onClick={() => setD(null)}>Cancelar</button><button className="btn-primary" onClick={guardarD} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</button></>}>
        {d && <div className="space-y-4">
          <Campo etiqueta="Nombre" requerido><input className="input" maxLength={100} value={d.nombre ?? ''} onChange={e => setD({ ...d, nombre: e.target.value })} /></Campo>
          <Campo etiqueta="Descripción"><input className="input" maxLength={300} value={d.descripcion ?? ''} onChange={e => setD({ ...d, descripcion: e.target.value })} /></Campo>
          <Campo etiqueta="Responsable de área" ayuda="Debe ser un empleado activo."><SelectorEmpleado valor={d.responsableId ?? null} estado="Activo" etiquetaInicial={d.responsable ?? undefined} onCambio={id => setD({ ...d, responsableId: id })} /></Campo>
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="accent-emerald-600" checked={d.activo ?? true} onChange={e => setD({ ...d, activo: e.target.checked })} />Departamento activo</label>
        </div>}
      </Modal>

      <Modal abierto={!!p} onCerrar={() => setP(null)} titulo={p?.id ? 'Editar puesto' : 'Nuevo puesto'}
        pie={<><button className="btn-secondary" onClick={() => setP(null)}>Cancelar</button><button className="btn-primary" onClick={guardarP} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</button></>}>
        {p && <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre" requerido className="sm:col-span-2"><input className="input" maxLength={100} value={p.nombre ?? ''} onChange={e => setP({ ...p, nombre: e.target.value })} /></Campo>
          <Campo etiqueta="Departamento" requerido className="sm:col-span-2"><select className="input" value={p.departamentoId ?? ''} onChange={e => setP({ ...p, departamentoId: Number(e.target.value) })}><option value="">Seleccione…</option>{deptos.datos?.filter(x => x.activo).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Campo>
          <Campo etiqueta="Salario mínimo"><input type="number" min={0} className="input" value={p.salarioMinimo ?? 0} onChange={e => setP({ ...p, salarioMinimo: Number(e.target.value) })} /></Campo>
          <Campo etiqueta="Salario máximo"><input type="number" min={0} className="input" value={p.salarioMaximo ?? 0} onChange={e => setP({ ...p, salarioMaximo: Number(e.target.value) })} /></Campo>
          <Campo etiqueta="Descripción" className="sm:col-span-2"><input className="input" maxLength={300} value={p.descripcion ?? ''} onChange={e => setP({ ...p, descripcion: e.target.value })} /></Campo>
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="accent-emerald-600" checked={p.activo ?? true} onChange={e => setP({ ...p, activo: e.target.checked })} />Puesto activo</label>
        </div>}
      </Modal>
    </>
  )
}
