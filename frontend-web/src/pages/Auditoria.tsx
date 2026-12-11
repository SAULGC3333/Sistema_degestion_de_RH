import { useState } from 'react'
import { api } from '../lib/api'
import { useCarga, useDebounce } from '../lib/hooks'
import { fechaHora } from '../lib/format'
import type { Pagina } from '../lib/types'
import { CajaBusqueda, EncabezadoPagina, ErrorAlerta, Paginacion, Spinner } from '../components/ui'

interface Reg { id: number; usuarioEmail: string; accion: string; entidad: string; entidadId: string | null; detalle: string | null; fecha: string }

export default function Auditoria() {
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)
  const q = useDebounce(busqueda)
  const { datos, cargando, error, recargar } = useCarga(() => api.get<Pagina<Reg>>('/api/auditoria', { params: { busqueda: q || undefined, pagina, tamano: 25 } }).then(r => r.data), [q, pagina])
  return (
    <>
      <EncabezadoPagina titulo="Historial de auditoría" descripcion="Registro de las acciones importantes realizadas en el sistema." />
      <div className="card">
        <div className="border-b border-slate-200 p-4"><CajaBusqueda className="max-w-sm" valor={busqueda} onCambio={v => { setBusqueda(v); setPagina(1) }} placeholder="Acción, entidad o usuario" /></div>
        {cargando && !datos ? <Spinner /> : error ? <div className="p-4"><ErrorAlerta mensaje={error} onReintentar={recargar} /></div> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[800px]"><thead className="bg-slate-50"><tr><th className="th">Fecha</th><th className="th">Usuario</th><th className="th">Acción</th><th className="th">Entidad</th><th className="th">Detalle</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{datos?.elementos.map(a => (
              <tr key={a.id}><td className="td whitespace-nowrap">{fechaHora(a.fecha)}</td><td className="td">{a.usuarioEmail || '—'}</td><td className="td font-mono text-xs">{a.accion}</td><td className="td">{a.entidad}{a.entidadId && <span className="text-slate-400"> #{a.entidadId}</span>}</td><td className="td max-w-md truncate" title={a.detalle ?? ''}>{a.detalle}</td></tr>))}</tbody></table></div>)}
        {datos && <Paginacion pagina={pagina} total={datos.total} tamano={25} onCambiar={setPagina} />}
      </div>
    </>
  )
}
