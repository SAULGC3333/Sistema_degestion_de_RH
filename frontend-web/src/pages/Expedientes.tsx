import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Eye, FileUp, Loader2, ShieldCheck, Trash2, FolderOpen } from 'lucide-react'
import { abrirEnPestana, api, descargar, mensajeError } from '../lib/api'
import { useCarga } from '../lib/hooks'
import { useCatalogos } from '../lib/catalogos'
import { fechaHora, tamano } from '../lib/format'
import type { Documento, Expediente, PendienteDocumentacion } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Campo, Confirmar, EncabezadoPagina, ErrorAlerta, EstadoVacio, Insignia, Modal, SelectorEmpleado, Spinner, tonoValidacion } from '../components/ui'

const EXT = '.pdf,.png,.jpg,.jpeg'
const MAX_MB = 10

export default function Expedientes() {
  const { sesion, puede } = useAuth()
  const { notificar } = useToast()
  const cat = useCatalogos()
  const [params, setParams] = useSearchParams()
  const verTodos = puede('expedientes.ver')
  const gestionar = puede('expedientes.gestionar')
  const empleadoId = verTodos ? (params.get('empleado') ? Number(params.get('empleado')) : null) : sesion?.empleadoId ?? null

  const { datos: exp, cargando, error, recargar } = useCarga(
    () => empleadoId ? api.get<Expediente>(`/api/empleados/${empleadoId}/expediente`).then(r => r.data) : Promise.resolve(null), [empleadoId])
  const { datos: pendientes } = useCarga(() => verTodos ? api.get<PendienteDocumentacion[]>('/api/expedientes/pendientes').then(r => r.data) : Promise.resolve([]), [])

  const [subir, setSubir] = useState(false)
  const [tipo, setTipo] = useState('IdentificacionOficial')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [obs, setObs] = useState('')
  const [visible, setVisible] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const [validando, setValidando] = useState<Documento | null>(null)
  const [estadoVal, setEstadoVal] = useState('Validado')
  const [obsVal, setObsVal] = useState('')
  const [eliminando, setEliminando] = useState<Documento | null>(null)

  const cerrarSubir = () => { setSubir(false); setArchivo(null); setObs(''); setVisible(true); if (input.current) input.current.value = '' }

  const enviarArchivo = async () => {
    if (!archivo) return notificar('error', 'Seleccione un archivo.')
    if (!EXT.split(',').some(e => archivo.name.toLowerCase().endsWith(e))) return notificar('error', 'Formato no permitido. Use PDF, PNG o JPG.')
    if (archivo.size > MAX_MB * 1024 * 1024) return notificar('error', `El archivo excede ${MAX_MB} MB.`)
    setOcupado(true)
    try {
      const fd = new FormData()
      fd.append('archivo', archivo); fd.append('tipo', tipo); fd.append('visibleParaEmpleado', String(visible))
      if (obs) fd.append('observaciones', obs)
      await api.post(`/api/empleados/${empleadoId}/documentos`, fd)
      notificar('exito', 'Documento cargado correctamente.'); cerrarSubir(); void recargar()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  const guardarValidacion = async () => {
    if (!validando) return
    setOcupado(true)
    try {
      await api.put(`/api/documentos/${validando.id}/validacion`, { estado: estadoVal, observaciones: obsVal || null })
      notificar('exito', 'Estado de validación actualizado.'); setValidando(null); void recargar()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  const eliminar = async () => {
    if (!eliminando) return
    setOcupado(true)
    try { await api.delete(`/api/documentos/${eliminando.id}`); notificar('exito', 'Documento eliminado.'); setEliminando(null); void recargar() }
    catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  const act = async (fn: () => Promise<void>) => { try { await fn() } catch (e) { notificar('error', mensajeError(e)) } }

  return (
    <>
      <EncabezadoPagina titulo={verTodos ? 'Expedientes digitales' : 'Mi expediente'} descripcion={verTodos ? 'Consulte, cargue y valide los documentos de cada empleado.' : 'Documentos autorizados de su expediente.'} />

      {verTodos && (
        <div className="card mb-6 p-4">
          <Campo etiqueta="Empleado"><SelectorEmpleado valor={empleadoId} onCambio={id => setParams(id ? { empleado: String(id) } : {})} /></Campo>
        </div>
      )}

      {!empleadoId ? (
        verTodos ? (
          <section className="card overflow-hidden">
            <h2 className="border-b border-slate-200 px-5 py-4 font-semibold text-slate-900">Empleados con documentación pendiente ({pendientes?.length ?? 0})</h2>
            {!pendientes?.length ? <EstadoVacio icono={<FolderOpen className="h-10 w-10" />} titulo="Seleccione un empleado" descripcion="Busque un empleado para consultar su expediente." /> : (
              <ul className="divide-y divide-slate-100">{pendientes.map(p => (
                <li key={p.empleadoId}><button className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50" onClick={() => setParams({ empleado: String(p.empleadoId) })}>
                  <span><span className="block text-sm font-medium text-slate-800">{p.empleado} <span className="font-normal text-slate-400">· {p.numeroEmpleado} · {p.departamento}</span></span>
                    <span className="block text-xs text-slate-500">Falta: {p.faltantes.join(', ')}</span></span>
                  <Insignia tono="ambar">{p.faltantes.length} pendiente(s)</Insignia></button></li>))}</ul>)}
          </section>
        ) : <EstadoVacio titulo="Su usuario no está vinculado a un empleado" />
      ) : cargando ? <Spinner /> : error || !exp ? <ErrorAlerta mensaje={error ?? 'No se pudo cargar el expediente'} onReintentar={recargar} /> : (
        <>
          {exp.documentosFaltantes.length > 0 && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><strong>Documentación pendiente:</strong> {exp.documentosFaltantes.join(', ')}.</div>)}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-slate-900">{exp.nombreEmpleado} <span className="font-normal text-slate-400">· {exp.documentos.length} documento(s)</span></h2>
              {gestionar && <button className="btn-primary" onClick={() => setSubir(true)}><FileUp className="h-4 w-4" />Cargar documento</button>}
            </div>
            {exp.documentos.length === 0 ? <EstadoVacio titulo="Sin documentos" descripcion="Aún no hay documentos cargados en este expediente." /> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[820px]"><thead className="bg-slate-50"><tr><th className="th">Tipo</th><th className="th">Archivo</th><th className="th">Fecha de carga</th><th className="th">Cargado por</th><th className="th">Validación</th><th className="th text-right">Acciones</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{exp.documentos.map(d => (
                  <tr key={d.id}>
                    <td className="td font-medium">{d.tipoEtiqueta}{!d.visibleParaEmpleado && <div className="text-xs font-normal text-slate-400">Solo RH</div>}</td>
                    <td className="td">{d.nombreArchivo}<div className="text-xs text-slate-400">{tamano(d.tamanoBytes)}</div></td>
                    <td className="td whitespace-nowrap">{fechaHora(d.fechaCarga)}</td><td className="td">{d.cargadoPor ?? '—'}</td>
                    <td className="td"><Insignia tono={tonoValidacion(d.estado)}>{d.estadoEtiqueta}</Insignia>{d.observaciones && <div className="mt-1 max-w-52 text-xs text-slate-500">{d.observaciones}</div>}</td>
                    <td className="td"><div className="flex justify-end gap-1">
                      <button className="btn-ghost" title="Ver" aria-label="Ver documento" onClick={() => act(() => abrirEnPestana(`/api/documentos/${d.id}/descargar`))}><Eye className="h-4 w-4" /></button>
                      <button className="btn-ghost" title="Descargar" aria-label="Descargar documento" onClick={() => act(() => descargar(`/api/documentos/${d.id}/descargar`, d.nombreArchivo))}><Download className="h-4 w-4" /></button>
                      {gestionar && <button className="btn-ghost text-emerald-700" title="Validar" aria-label="Validar documento" onClick={() => { setValidando(d); setEstadoVal(d.estado === 'Pendiente' ? 'Validado' : d.estado); setObsVal(d.observaciones ?? '') }}><ShieldCheck className="h-4 w-4" /></button>}
                      {gestionar && !d.contratoId && <button className="btn-ghost text-red-600" title="Eliminar" aria-label="Eliminar documento" onClick={() => setEliminando(d)}><Trash2 className="h-4 w-4" /></button>}
                    </div></td>
                  </tr>))}</tbody></table></div>)}
          </section>
        </>
      )}

      <Modal abierto={subir} onCerrar={cerrarSubir} titulo="Cargar documento"
        pie={<><button className="btn-secondary" onClick={cerrarSubir} disabled={ocupado}>Cancelar</button><button className="btn-primary" onClick={enviarArchivo} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Cargar</button></>}>
        <div className="space-y-4">
          <Campo etiqueta="Tipo de documento" requerido><select className="input" value={tipo} onChange={e => setTipo(e.target.value)}>
            {cat?.tiposDocumento.filter(t => t.valor !== 'ContratoLaboral').map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select></Campo>
          <Campo etiqueta="Archivo" requerido ayuda={`PDF, PNG o JPG. Máximo ${MAX_MB} MB.`}>
            <input ref={input} type="file" accept={EXT} className="input file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-brand-700" onChange={e => setArchivo(e.target.files?.[0] ?? null)} /></Campo>
          <Campo etiqueta="Observaciones"><textarea className="input" rows={2} maxLength={500} value={obs} onChange={e => setObs(e.target.value)} /></Campo>
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} className="h-4 w-4 accent-emerald-600" />Visible para el empleado</label>
        </div>
      </Modal>

      <Modal abierto={!!validando} onCerrar={() => setValidando(null)} titulo="Validar documento"
        pie={<><button className="btn-secondary" onClick={() => setValidando(null)}>Cancelar</button><button className="btn-primary" onClick={guardarValidacion} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</button></>}>
        <p className="mb-4 text-sm text-slate-600">{validando?.tipoEtiqueta} — {validando?.nombreArchivo}</p>
        <div className="space-y-4">
          <Campo etiqueta="Estado"><select className="input" value={estadoVal} onChange={e => setEstadoVal(e.target.value)}>{cat?.estadosValidacion.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select></Campo>
          <Campo etiqueta="Observaciones" requerido={estadoVal === 'Rechazado'}><textarea className="input" rows={2} value={obsVal} maxLength={500} onChange={e => setObsVal(e.target.value)} /></Campo>
        </div>
      </Modal>

      <Confirmar abierto={!!eliminando} titulo="Eliminar documento" peligro textoConfirmar="Eliminar" ocupado={ocupado} onCerrar={() => setEliminando(null)} onConfirmar={eliminar}
        mensaje={<>¿Eliminar definitivamente <strong>{eliminando?.nombreArchivo}</strong>? Esta acción quedará registrada en la auditoría.</>} />
    </>
  )
}
