import { useState } from 'react'
import { BarChart3, Download, FileSpreadsheet, FileText, Loader2, Search } from 'lucide-react'
import { api, descargar, mensajeError } from '../lib/api'
import { useCatalogos, useDepartamentos } from '../lib/catalogos'
import type { TablaReporte } from '../lib/types'
import { useToast } from '../context/ToastContext'
import { Campo, EncabezadoPagina, EstadoVacio } from '../components/ui'

export default function Reportes() {
  const { notificar } = useToast()
  const cat = useCatalogos()
  const deptos = useDepartamentos()
  const [tipo, setTipo] = useState('empleados')
  const [f, setF] = useState({ desde: '', hasta: '', departamentoId: '', estado: '', tipoContrato: '' })
  const [tabla, setTabla] = useState<TablaReporte | null>(null)
  const [cargando, setCargando] = useState(false)
  const [exportando, setExportando] = useState('')

  const params = (formato: string) => ({ formato, desde: f.desde || undefined, hasta: f.hasta || undefined, departamentoId: f.departamentoId || undefined, estado: f.estado || undefined, tipoContrato: f.tipoContrato || undefined })

  const generar = async () => {
    if (f.desde && f.hasta && f.hasta < f.desde) return notificar('error', 'La fecha final no puede ser anterior a la inicial.')
    setCargando(true)
    try { setTabla((await api.get<TablaReporte>(`/api/reportes/${tipo}`, { params: params('json') })).data) }
    catch (e) { notificar('error', mensajeError(e)) } finally { setCargando(false) }
  }
  const exportar = async (formato: 'xlsx' | 'csv' | 'pdf') => {
    setExportando(formato)
    try { await descargar(`/api/reportes/${tipo}`, undefined, params(formato)); notificar('exito', `Reporte exportado en ${formato.toUpperCase()}.`) }
    catch (e) { notificar('error', mensajeError(e)) } finally { setExportando('') }
  }

  return (
    <>
      <EncabezadoPagina titulo="Reportes y estadísticas" descripcion="Genere reportes con filtros y expórtelos a Excel, CSV o PDF." />
      <div className="card p-5">
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          <Campo etiqueta="Reporte"><select className="input" value={tipo} onChange={e => { setTipo(e.target.value); setTabla(null) }}><option value="empleados">Empleados</option><option value="movimientos">Altas y bajas</option><option value="contratos">Contratos</option></select></Campo>
          <Campo etiqueta="Periodo: desde"><input type="date" className="input" value={f.desde} onChange={e => setF({ ...f, desde: e.target.value })} /></Campo>
          <Campo etiqueta="Periodo: hasta"><input type="date" className="input" value={f.hasta} onChange={e => setF({ ...f, hasta: e.target.value })} /></Campo>
          <Campo etiqueta="Departamento"><select className="input" value={f.departamentoId} onChange={e => setF({ ...f, departamentoId: e.target.value })}><option value="">Todos</option>{deptos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}</select></Campo>
          <Campo etiqueta="Estado laboral"><select className="input" value={f.estado} onChange={e => setF({ ...f, estado: e.target.value })}><option value="">Todos</option>{cat?.estadosLaborales.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select></Campo>
          <Campo etiqueta="Tipo de contrato"><select className="input" value={f.tipoContrato} onChange={e => setF({ ...f, tipoContrato: e.target.value })}><option value="">Todos</option>{cat?.tiposContrato.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}</select></Campo>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={generar} disabled={cargando}>{cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Generar vista previa</button>
          <span className="mx-2 hidden h-6 w-px bg-slate-200 sm:block" />
          {([['xlsx', 'Excel', FileSpreadsheet], ['csv', 'CSV', FileText], ['pdf', 'PDF', Download]] as const).map(([fmt, txt, Ico]) => (
            <button key={fmt} className="btn-secondary" onClick={() => exportar(fmt)} disabled={!!exportando}>{exportando === fmt ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ico className="h-4 w-4" />}{txt}</button>))}
        </div>
      </div>

      <div className="card mt-6 overflow-hidden">
        {!tabla ? <EstadoVacio icono={<BarChart3 className="h-10 w-10" />} titulo="Sin vista previa" descripcion="Elija los filtros y presione «Generar vista previa»." /> : (
          <>
            <div className="border-b border-slate-200 px-5 py-4"><h2 className="font-semibold text-slate-900">{tabla.titulo}</h2><p className="text-sm text-slate-500">{tabla.subtitulo} · {tabla.total} registro(s)</p></div>
            {tabla.total === 0 ? <EstadoVacio titulo="Sin resultados" descripcion="Ningún registro coincide con los filtros." /> : (
              <div className="max-h-[32rem] overflow-auto"><table className="w-full min-w-[800px]"><thead className="sticky top-0 bg-slate-50"><tr>{tabla.columnas.map(c => <th key={c} className="th">{c}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">{tabla.filas.map((fila, i) => <tr key={i} className="hover:bg-slate-50/70">{fila.map((v, j) => <td key={j} className="td whitespace-nowrap">{v}</td>)}</tr>)}</tbody></table></div>)}
          </>)}
      </div>
    </>
  )
}
