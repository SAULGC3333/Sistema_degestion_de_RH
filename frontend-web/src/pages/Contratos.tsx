import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Ban, Download, FilePlus2, FileText, Loader2, Pencil, Plus } from 'lucide-react'
import { api, descargar, mensajeError } from '../lib/api'
import { useCarga, useDebounce } from '../lib/hooks'
import { useCatalogos } from '../lib/catalogos'
import { fecha, hoyIso, moneda } from '../lib/format'
import type { Contrato, Plantilla } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { CajaBusqueda, Campo, Confirmar, EncabezadoPagina, ErrorAlerta, EstadoVacio, Insignia, Modal, SelectorEmpleado, Spinner, tonoContrato } from '../components/ui'

const TEMPORALES = ['TiempoDeterminado', 'ObraDeterminada', 'PeriodoDePrueba', 'Capacitacion']
const ESTADOS = [['', 'Todos'], ['vigentes', 'Vigentes'], ['porVencer', 'Por vencer'], ['vencidos', 'Vencidos'], ['cancelados', 'Cancelados']]

export default function Contratos() {
  const { puede } = useAuth()
  const { notificar } = useToast()
  const cat = useCatalogos()
  const [params] = useSearchParams()
  const ver = puede('contratos.ver'); const gestionar = puede('contratos.gestionar')
  const [pestana, setPestana] = useState<'contratos' | 'plantillas'>('contratos')
  const [estado, setEstado] = useState('')
  const [tipo, setTipo] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const q = useDebounce(busqueda)
  const empleadoParam = params.get('empleado')

  const { datos, cargando, error, recargar } = useCarga(
    () => api.get<Contrato[]>('/api/contratos', { params: { estado: estado || undefined, tipo: tipo || undefined, busqueda: q || undefined, empleadoId: empleadoParam || undefined } }).then(r => r.data), [estado, tipo, q, empleadoParam])
  const { datos: plantillas, recargar: recargarPlantillas } = useCarga(() => ver ? api.get<Plantilla[]>('/api/plantillas-contrato').then(r => r.data) : Promise.resolve([] as Plantilla[]), [])

  const [nuevo, setNuevo] = useState<Partial<{ id: number; empleadoId: number | null; tipo: string; fechaInicio: string; fechaVencimiento: string; salario: string; plantillaId: string; observaciones: string }> | null>(null)
  const [cancelando, setCancelando] = useState<Contrato | null>(null)
  const [generando, setGenerando] = useState<number | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [plantilla, setPlantilla] = useState<Partial<Plantilla> | null>(null)

  const guardar = async () => {
    if (!nuevo) return
    if (!nuevo.empleadoId) return notificar('error', 'Seleccione un empleado.')
    if (!(Number(nuevo.salario) > 0)) return notificar('error', 'El salario debe ser mayor que cero.')
    if (TEMPORALES.includes(nuevo.tipo!) && !nuevo.fechaVencimiento) return notificar('error', 'Este tipo de contrato requiere fecha de vencimiento.')
    setOcupado(true)
    try {
      const cuerpo = { empleadoId: nuevo.empleadoId, tipo: nuevo.tipo, fechaInicio: nuevo.fechaInicio, fechaVencimiento: nuevo.fechaVencimiento || null, salario: Number(nuevo.salario), plantillaId: nuevo.plantillaId ? Number(nuevo.plantillaId) : null, observaciones: nuevo.observaciones || null }
      if (nuevo.id) await api.put(`/api/contratos/${nuevo.id}`, cuerpo); else await api.post('/api/contratos', cuerpo)
      notificar('exito', nuevo.id ? 'Contrato actualizado.' : 'Contrato registrado.'); setNuevo(null); void recargar()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  const generar = async (c: Contrato) => {
    setGenerando(c.id)
    try { await api.post(`/api/contratos/${c.id}/generar-pdf`); notificar('exito', `PDF del contrato ${c.folio} generado.`); void recargar() }
    catch (e) { notificar('error', mensajeError(e)) } finally { setGenerando(null) }
  }
  const cancelar = async () => {
    if (!cancelando) return
    setOcupado(true)
    try { await api.post(`/api/contratos/${cancelando.id}/cancelar`); notificar('exito', 'Contrato cancelado.'); setCancelando(null); void recargar() }
    catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }
  const guardarPlantilla = async () => {
    if (!plantilla?.nombre || !plantilla.contenido) return notificar('error', 'Nombre y contenido son obligatorios.')
    setOcupado(true)
    try {
      const cuerpo = { nombre: plantilla.nombre, tipoContrato: plantilla.tipoContrato ?? 'Indeterminado', contenido: plantilla.contenido, esDemostracion: plantilla.esDemostracion ?? true, activa: plantilla.activa ?? true }
      if (plantilla.id) await api.put(`/api/plantillas-contrato/${plantilla.id}`, cuerpo); else await api.post('/api/plantillas-contrato', cuerpo)
      notificar('exito', 'Plantilla guardada.'); setPlantilla(null); void recargarPlantillas()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  return (
    <>
      <EncabezadoPagina titulo={ver ? 'Contratos' : 'Mis contratos'} descripcion={ver ? 'Administración de contratos laborales, plantillas y vencimientos.' : 'Consulte y descargue sus contratos disponibles.'}
        acciones={gestionar && pestana === 'contratos' ? <button className="btn-primary" onClick={() => setNuevo({ tipo: 'Indeterminado', fechaInicio: hoyIso(), salario: '' })}><Plus className="h-4 w-4" />Nuevo contrato</button>
          : gestionar ? <button className="btn-primary" onClick={() => setPlantilla({ tipoContrato: 'Indeterminado', esDemostracion: true, activa: true })}><Plus className="h-4 w-4" />Nueva plantilla</button> : undefined} />

      {gestionar && (
        <div className="mb-4 flex gap-1 border-b border-slate-200">
          {(['contratos', 'plantillas'] as const).map(p => <button key={p} onClick={() => setPestana(p)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${pestana === p ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>{p === 'contratos' ? 'Contratos' : 'Plantillas'}</button>)}
        </div>)}

      {pestana === 'contratos' ? (
        <div className="card">
          {ver && <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
            <div className="flex flex-wrap gap-1">{ESTADOS.map(([v, t]) => <button key={v} onClick={() => setEstado(v)} className={`rounded-full px-3 py-1 text-sm ${estado === v ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{t}</button>)}</div>
            <select className="input max-w-56" aria-label="Tipo de contrato" value={tipo} onChange={e => setTipo(e.target.value)}><option value="">Todos los tipos</option>{cat?.tiposContrato.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select>
            <CajaBusqueda className="min-w-56 flex-1" valor={busqueda} onCambio={setBusqueda} placeholder="Folio, empleado o número" />
          </div>}
          {cargando && !datos ? <Spinner /> : error ? <div className="p-4"><ErrorAlerta mensaje={error} onReintentar={recargar} /></div> : !datos?.length ? <EstadoVacio icono={<FileText className="h-10 w-10" />} titulo="No hay contratos" descripcion="No se encontraron contratos con los filtros seleccionados." /> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead className="bg-slate-50"><tr><th className="th">Folio</th>{ver && <th className="th">Empleado</th>}<th className="th">Tipo</th><th className="th">Inicio</th><th className="th">Vencimiento</th><th className="th">Salario</th><th className="th">Estado</th><th className="th text-right">Acciones</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{datos.map(c => (
                <tr key={c.id} className="hover:bg-slate-50/70"><td className="td font-mono text-xs">{c.folio}</td>
                  {ver && <td className="td font-medium">{c.empleado}<div className="text-xs font-normal text-slate-400">{c.numeroEmpleado} · {c.departamento}</div></td>}
                  <td className="td">{c.tipoEtiqueta}</td><td className="td whitespace-nowrap">{fecha(c.fechaInicio)}</td><td className="td whitespace-nowrap">{c.fechaVencimiento ? fecha(c.fechaVencimiento) : 'Indefinido'}</td><td className="td">{moneda(c.salario)}</td>
                  <td className="td"><Insignia tono={tonoContrato(c.estado)}>{c.estado}</Insignia>{c.estado === 'Por vencer' && <div className="mt-1 text-xs text-amber-700">{c.diasParaVencer} día(s)</div>}</td>
                  <td className="td"><div className="flex justify-end gap-1">
                    {c.tienePdf && <button className="btn-ghost" title="Descargar PDF" aria-label={`Descargar contrato ${c.folio}`} onClick={() => descargar(`/api/contratos/${c.id}/descargar`, `Contrato_${c.folio}.pdf`).catch(e => notificar('error', mensajeError(e)))}><Download className="h-4 w-4" /></button>}
                    {gestionar && !c.cancelado && <button className="btn-ghost text-brand-700" title="Generar PDF" aria-label={`Generar PDF de ${c.folio}`} disabled={generando === c.id} onClick={() => generar(c)}>{generando === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FilePlus2 className="h-4 w-4" />}</button>}
                    {gestionar && !c.cancelado && <button className="btn-ghost" title="Editar" aria-label={`Editar ${c.folio}`} onClick={() => setNuevo({ id: c.id, empleadoId: c.empleadoId, tipo: c.tipo, fechaInicio: c.fechaInicio, fechaVencimiento: c.fechaVencimiento ?? '', salario: String(c.salario), plantillaId: c.plantillaId ? String(c.plantillaId) : '', observaciones: c.observaciones ?? '' })}><Pencil className="h-4 w-4" /></button>}
                    {gestionar && !c.cancelado && <button className="btn-ghost text-red-600" title="Cancelar" aria-label={`Cancelar ${c.folio}`} onClick={() => setCancelando(c)}><Ban className="h-4 w-4" /></button>}
                  </div></td></tr>))}</tbody></table></div>)}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Las plantillas incluidas son <strong>ejemplos de demostración</strong>; no son documentos legales oficiales. Use marcadores como <code>{'{{Empleado.NombreCompleto}}'}</code> o <code>{'{{Contrato.FechaInicio}}'}</code>.</div>
          {plantillas?.map(p => (
            <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div><p className="font-medium text-slate-900">{p.nombre}</p><p className="text-sm text-slate-500">{p.tipoEtiqueta}</p></div>
              <div className="flex items-center gap-2">{p.esDemostracion && <Insignia tono="ambar">Ejemplo de demostración</Insignia>}{!p.activa && <Insignia>Inactiva</Insignia>}
                <button className="btn-secondary" onClick={() => setPlantilla(p)}><Pencil className="h-4 w-4" />Editar</button></div></div>))}
        </div>)}

      <Modal abierto={!!nuevo} onCerrar={() => setNuevo(null)} titulo={nuevo?.id ? 'Editar contrato' : 'Nuevo contrato'} ancho="max-w-xl"
        pie={<><button className="btn-secondary" onClick={() => setNuevo(null)} disabled={ocupado}>Cancelar</button><button className="btn-primary" onClick={guardar} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</button></>}>
        {nuevo && <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Empleado" requerido className="sm:col-span-2"><SelectorEmpleado valor={nuevo.empleadoId ?? null} estado="Activo" deshabilitado={!!nuevo.id} onCambio={id => setNuevo({ ...nuevo, empleadoId: id })} /></Campo>
          <Campo etiqueta="Tipo de contrato" requerido><select className="input" value={nuevo.tipo} onChange={e => setNuevo({ ...nuevo, tipo: e.target.value })}>{cat?.tiposContrato.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select></Campo>
          <Campo etiqueta="Salario mensual (MXN)" requerido><input type="number" min={0} className="input" value={nuevo.salario} onChange={e => setNuevo({ ...nuevo, salario: e.target.value })} /></Campo>
          <Campo etiqueta="Fecha de inicio" requerido><input type="date" className="input" value={nuevo.fechaInicio} onChange={e => setNuevo({ ...nuevo, fechaInicio: e.target.value })} /></Campo>
          <Campo etiqueta="Fecha de vencimiento" requerido={TEMPORALES.includes(nuevo.tipo ?? '')}><input type="date" className="input" value={nuevo.fechaVencimiento ?? ''} onChange={e => setNuevo({ ...nuevo, fechaVencimiento: e.target.value })} /></Campo>
          <Campo etiqueta="Plantilla" className="sm:col-span-2" ayuda="Si no elige una, se usa la plantilla del tipo de contrato."><select className="input" value={nuevo.plantillaId ?? ''} onChange={e => setNuevo({ ...nuevo, plantillaId: e.target.value })}><option value="">Automática</option>{plantillas?.filter(p => p.activa).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Campo>
          <Campo etiqueta="Observaciones" className="sm:col-span-2"><textarea className="input" rows={2} maxLength={500} value={nuevo.observaciones ?? ''} onChange={e => setNuevo({ ...nuevo, observaciones: e.target.value })} /></Campo>
        </div>}
      </Modal>

      <Modal abierto={!!plantilla} onCerrar={() => setPlantilla(null)} titulo={plantilla?.id ? 'Editar plantilla' : 'Nueva plantilla'} ancho="max-w-3xl"
        pie={<><button className="btn-secondary" onClick={() => setPlantilla(null)}>Cancelar</button><button className="btn-primary" onClick={guardarPlantilla} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</button></>}>
        {plantilla && <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombre" requerido><input className="input" value={plantilla.nombre ?? ''} onChange={e => setPlantilla({ ...plantilla, nombre: e.target.value })} /></Campo>
            <Campo etiqueta="Tipo de contrato"><select className="input" value={plantilla.tipoContrato} onChange={e => setPlantilla({ ...plantilla, tipoContrato: e.target.value as Plantilla['tipoContrato'] })}>{cat?.tiposContrato.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select></Campo>
          </div>
          <Campo etiqueta="Contenido" requerido ayuda="Separe los párrafos con una línea en blanco. Marcadores: {{Empleado.NombreCompleto}}, {{Empleado.Curp}}, {{Empleado.Puesto}}, {{Contrato.Folio}}, {{Contrato.FechaInicio}}, {{Contrato.FechaVencimiento}}, {{Contrato.Salario}}, {{Empresa.Nombre}}, {{Fecha.Hoy}}…">
            <textarea className="input font-mono text-xs" rows={14} value={plantilla.contenido ?? ''} onChange={e => setPlantilla({ ...plantilla, contenido: e.target.value })} /></Campo>
          <div className="flex gap-6 text-sm text-slate-700">
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-emerald-600" checked={plantilla.esDemostracion ?? true} onChange={e => setPlantilla({ ...plantilla, esDemostracion: e.target.checked })} />Marcar como ejemplo de demostración</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-emerald-600" checked={plantilla.activa ?? true} onChange={e => setPlantilla({ ...plantilla, activa: e.target.checked })} />Activa</label></div>
        </div>}
      </Modal>

      <Confirmar abierto={!!cancelando} titulo="Cancelar contrato" peligro textoConfirmar="Cancelar contrato" ocupado={ocupado} onCerrar={() => setCancelando(null)} onConfirmar={cancelar}
        mensaje={<>¿Cancelar el contrato <strong>{cancelando?.folio}</strong> de {cancelando?.empleado}? No podrá modificarse después.</>} />
    </>
  )
}
