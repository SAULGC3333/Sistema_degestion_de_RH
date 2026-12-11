import { useState } from 'react'
import { ArrowLeftRight, Loader2, UserMinus, UserPlus } from 'lucide-react'
import { api, mensajeError } from '../lib/api'
import { useCarga, useDebounce } from '../lib/hooks'
import { useCatalogos, useDepartamentos, usePuestos } from '../lib/catalogos'
import { fecha, hoyIso, moneda } from '../lib/format'
import type { EmpleadoLista, Movimiento, Pagina } from '../lib/types'
import { useToast } from '../context/ToastContext'
import { CajaBusqueda, Campo, EncabezadoPagina, ErrorAlerta, EstadoVacio, Insignia, Modal, Paginacion, SelectorEmpleado, Spinner } from '../components/ui'

const TAM = 15

export default function Movimientos() {
  const { notificar } = useToast()
  const cat = useCatalogos()
  const deptos = useDepartamentos(true)
  const [tipo, setTipo] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)
  const q = useDebounce(busqueda)
  const { datos, cargando, error, recargar } = useCarga(
    () => api.get<Pagina<Movimiento>>('/api/movimientos', { params: { tipo: tipo || undefined, desde: desde || undefined, hasta: hasta || undefined, busqueda: q || undefined, pagina, tamano: TAM } }).then(r => r.data), [tipo, desde, hasta, q, pagina])

  const [modo, setModo] = useState<'alta' | 'baja' | null>(null)
  const [emp, setEmp] = useState<EmpleadoLista | null>(null)
  const [f, setF] = useState({ fecha: hoyIso(), departamentoId: '', puestoId: '', tipoContrato: 'Indeterminado', salario: '', motivo: '', observaciones: '' })
  const [ocupado, setOcupado] = useState(false)
  const puestos = usePuestos(f.departamentoId ? Number(f.departamentoId) : null)

  const cerrar = () => { setModo(null); setEmp(null); setF({ fecha: hoyIso(), departamentoId: '', puestoId: '', tipoContrato: 'Indeterminado', salario: '', motivo: '', observaciones: '' }) }

  const elegir = (e?: EmpleadoLista) => {
    setEmp(e ?? null)
    if (e && modo === 'alta') setF(p => ({ ...p, departamentoId: String(e.departamentoId), puestoId: String(e.puestoId), tipoContrato: e.tipoContrato }))
  }

  const guardar = async () => {
    if (!emp) return notificar('error', 'Seleccione un empleado.')
    setOcupado(true)
    try {
      if (modo === 'alta') {
        if (!f.departamentoId || !f.puestoId || !(Number(f.salario) > 0)) { notificar('error', 'Complete departamento, puesto y salario.'); return }
        await api.post('/api/movimientos/altas', { empleadoId: emp.id, fecha: f.fecha, departamentoId: Number(f.departamentoId), puestoId: Number(f.puestoId), tipoContrato: f.tipoContrato, salario: Number(f.salario), observaciones: f.observaciones || null })
        notificar('exito', `Alta registrada para ${emp.nombreCompleto}.`)
      } else {
        if (!f.motivo.trim()) { notificar('error', 'Indique el motivo de la baja.'); return }
        await api.post('/api/movimientos/bajas', { empleadoId: emp.id, fecha: f.fecha, motivo: f.motivo, observaciones: f.observaciones || null })
        notificar('exito', `Baja registrada para ${emp.nombreCompleto}.`)
      }
      cerrar(); void recargar()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  return (
    <>
      <EncabezadoPagina titulo="Altas y bajas de personal" descripcion="Historial de movimientos laborales. Los registros nunca se eliminan."
        acciones={<><button className="btn-secondary" onClick={() => setModo('baja')}><UserMinus className="h-4 w-4" />Registrar baja</button>
          <button className="btn-primary" onClick={() => setModo('alta')}><UserPlus className="h-4 w-4" />Registrar alta</button></>} />
      <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">Los empleados nuevos se dan de alta automáticamente al registrarlos en el módulo Empleados. Aquí se registran <strong>reingresos</strong> de personal inactivo y las <strong>bajas</strong>.</div>

      <div className="card">
        <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-4">
          <CajaBusqueda valor={busqueda} onCambio={v => { setBusqueda(v); setPagina(1) }} placeholder="Nombre o número" />
          <select className="input" aria-label="Tipo de movimiento" value={tipo} onChange={e => { setTipo(e.target.value); setPagina(1) }}><option value="">Altas y bajas</option><option value="Alta">Solo altas</option><option value="Baja">Solo bajas</option></select>
          <input type="date" className="input" aria-label="Desde" value={desde} onChange={e => { setDesde(e.target.value); setPagina(1) }} />
          <input type="date" className="input" aria-label="Hasta" value={hasta} onChange={e => { setHasta(e.target.value); setPagina(1) }} />
        </div>
        {cargando && !datos ? <Spinner /> : error ? <div className="p-4"><ErrorAlerta mensaje={error} onReintentar={recargar} /></div> : !datos?.elementos.length ? <EstadoVacio icono={<ArrowLeftRight className="h-10 w-10" />} titulo="Sin movimientos" descripcion="No hay movimientos para los filtros elegidos." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead className="bg-slate-50"><tr><th className="th">Fecha</th><th className="th">Movimiento</th><th className="th">Empleado</th><th className="th">Departamento / Puesto</th><th className="th">Contrato</th><th className="th">Salario</th><th className="th">Motivo / Obs.</th><th className="th">Registró</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{datos.elementos.map(m => (
              <tr key={m.id}><td className="td whitespace-nowrap">{fecha(m.fecha)}</td><td className="td"><Insignia tono={m.tipo === 'Alta' ? 'verde' : 'ambar'}>{m.tipoEtiqueta}</Insignia></td>
                <td className="td font-medium">{m.empleado}<div className="text-xs font-normal text-slate-400">{m.numeroEmpleado}</div></td>
                <td className="td">{m.departamento}<div className="text-xs text-slate-400">{m.puesto}</div></td><td className="td">{m.tipoContratoEtiqueta ?? '—'}</td><td className="td">{moneda(m.salario)}</td>
                <td className="td max-w-56">{m.motivo ?? ''}{m.observaciones && <div className="text-xs text-slate-400">{m.observaciones}</div>}</td><td className="td">{m.registradoPor ?? '—'}</td></tr>))}</tbody></table></div>)}
        {datos && datos.total > 0 && <Paginacion pagina={pagina} total={datos.total} tamano={TAM} onCambiar={setPagina} />}
      </div>

      <Modal abierto={!!modo} onCerrar={cerrar} titulo={modo === 'alta' ? 'Registrar alta (reingreso)' : 'Registrar baja'} ancho="max-w-xl"
        pie={<><button className="btn-secondary" onClick={cerrar} disabled={ocupado}>Cancelar</button><button className={modo === 'baja' ? 'btn-danger' : 'btn-primary'} onClick={guardar} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Registrar</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta={modo === 'alta' ? 'Empleado inactivo' : 'Empleado activo'} requerido className="sm:col-span-2" key={modo}>
            <SelectorEmpleado valor={emp?.id ?? null} estado={modo === 'alta' ? 'Inactivo' : 'Activo'} onCambio={(_, e) => elegir(e)} /></Campo>
          <Campo etiqueta={modo === 'alta' ? 'Fecha de ingreso' : 'Fecha de baja'} requerido><input type="date" className="input" value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} /></Campo>
          {modo === 'alta' ? <>
            <Campo etiqueta="Tipo de contrato" requerido><select className="input" value={f.tipoContrato} onChange={e => setF({ ...f, tipoContrato: e.target.value })}>{cat?.tiposContrato.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select></Campo>
            <Campo etiqueta="Departamento" requerido><select className="input" value={f.departamentoId} onChange={e => setF({ ...f, departamentoId: e.target.value, puestoId: '' })}><option value="">Seleccione…</option>{deptos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}</select></Campo>
            <Campo etiqueta="Puesto inicial" requerido><select className="input" value={f.puestoId} onChange={e => setF({ ...f, puestoId: e.target.value })}><option value="">Seleccione…</option>{puestos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Campo>
            <Campo etiqueta="Salario registrado (MXN)" requerido><input type="number" min={0} className="input" value={f.salario} onChange={e => setF({ ...f, salario: e.target.value })} /></Campo>
          </> : <Campo etiqueta="Motivo" requerido><input className="input" maxLength={200} value={f.motivo} onChange={e => setF({ ...f, motivo: e.target.value })} placeholder="Ej. Renuncia voluntaria" /></Campo>}
          <Campo etiqueta="Observaciones" className="sm:col-span-2"><textarea className="input" rows={2} maxLength={500} value={f.observaciones} onChange={e => setF({ ...f, observaciones: e.target.value })} /></Campo>
        </div>
        <p className="mt-3 text-xs text-slate-400">El movimiento quedará registrado a nombre de su usuario.</p>
      </Modal>
    </>
  )
}
