import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, FileSignature, FolderOpen, Pencil } from 'lucide-react'
import { api } from '../lib/api'
import { useCarga } from '../lib/hooks'
import { fecha, moneda } from '../lib/format'
import type { EmpleadoDetalle as Det, Movimiento } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { EncabezadoPagina, ErrorAlerta, Insignia, Spinner, tonoEstadoLaboral } from '../components/ui'

export function DatosEmpleado({ e, mostrarSensibles = true }: { e: Det; mostrarSensibles?: boolean }) {
  const D = ({ t, v }: { t: string; v: React.ReactNode }) => (<div><dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{t}</dt><dd className="mt-0.5 text-sm text-slate-800">{v || '—'}</dd></div>)
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5"><h2 className="mb-4 font-semibold text-slate-900">Datos personales</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <D t="Nombre completo" v={e.nombreCompleto} /><D t="Fecha de nacimiento" v={fecha(e.fechaNacimiento)} />
          {mostrarSensibles && <><D t="CURP" v={<span className="font-mono">{e.curp}</span>} /><D t="RFC" v={<span className="font-mono">{e.rfc}</span>} /><D t="NSS" v={<span className="font-mono">{e.nss}</span>} /></>}
          <D t="Teléfono" v={e.telefono} /><D t="Correo electrónico" v={e.correo} /><div className="sm:col-span-2"><D t="Domicilio" v={e.domicilio} /></div>
        </dl></section>
      <section className="card p-5"><h2 className="mb-4 font-semibold text-slate-900">Información laboral</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <D t="Número de empleado" v={<span className="font-mono">{e.numeroEmpleado}</span>} /><D t="Estado" v={<Insignia tono={tonoEstadoLaboral(e.estado)}>{e.estado}</Insignia>} />
          <D t="Departamento" v={e.departamento} /><D t="Puesto" v={e.puesto} /><D t="Tipo de contrato" v={e.tipoContratoEtiqueta} /><D t="Salario mensual" v={moneda(e.salario)} />
          <D t="Fecha de ingreso" v={fecha(e.fechaIngreso)} />{e.fechaBaja && <D t="Fecha de baja" v={fecha(e.fechaBaja)} />}
          {e.esResponsableDeArea && <D t="Cargo adicional" v={<Insignia tono="azul">Responsable de área</Insignia>} />}
        </dl></section>
      <section className="card p-5 lg:col-span-2"><h2 className="mb-4 font-semibold text-slate-900">Contacto de emergencia</h2>
        <dl className="grid gap-4 sm:grid-cols-3"><D t="Nombre" v={e.contactoEmergenciaNombre} /><D t="Teléfono" v={e.contactoEmergenciaTelefono} /><D t="Parentesco" v={e.contactoEmergenciaParentesco} /></dl></section>
    </div>
  )
}

export default function EmpleadoDetalle() {
  const { id } = useParams()
  const { puede } = useAuth()
  const { datos: e, cargando, error, recargar } = useCarga(() => api.get<Det>(`/api/empleados/${id}`).then(r => r.data), [id])
  const { datos: historial } = useCarga(() => puede('movimientos.gestionar') ? api.get<Movimiento[]>(`/api/movimientos/empleado/${id}`).then(r => r.data) : Promise.resolve([] as Movimiento[]), [id])

  if (cargando) return <Spinner />
  if (error || !e) return <ErrorAlerta mensaje={error ?? 'Empleado no encontrado'} onReintentar={recargar} />
  return (
    <>
      <EncabezadoPagina titulo={e.nombreCompleto} descripcion={`${e.numeroEmpleado} · ${e.puesto} · ${e.departamento}`}
        acciones={<>
          <Link to="/empleados" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Empleados</Link>
          {puede('expedientes.ver') && <Link to={`/expedientes?empleado=${e.id}`} className="btn-secondary"><FolderOpen className="h-4 w-4" />Expediente</Link>}
          {puede('contratos.ver') && <Link to={`/contratos?empleado=${e.id}`} className="btn-secondary"><FileSignature className="h-4 w-4" />Contratos</Link>}
          {puede('empleados.gestionar') && <Link to={`/empleados/${e.id}/editar`} className="btn-primary"><Pencil className="h-4 w-4" />Editar</Link>}
        </>} />
      <DatosEmpleado e={e} />
      {historial && historial.length > 0 && (
        <section className="card mt-6 overflow-hidden">
          <h2 className="border-b border-slate-200 px-5 py-4 font-semibold text-slate-900">Historial laboral</h2>
          <div className="overflow-x-auto"><table className="w-full min-w-[640px]"><thead className="bg-slate-50"><tr><th className="th">Fecha</th><th className="th">Movimiento</th><th className="th">Departamento</th><th className="th">Puesto</th><th className="th">Motivo</th><th className="th">Registró</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{historial.map(m => (
              <tr key={m.id}><td className="td">{fecha(m.fecha)}</td><td className="td"><Insignia tono={m.tipo === 'Alta' ? 'verde' : 'ambar'}>{m.tipoEtiqueta}</Insignia></td>
                <td className="td">{m.departamento}</td><td className="td">{m.puesto}</td><td className="td">{m.motivo ?? m.observaciones ?? '—'}</td><td className="td">{m.registradoPor ?? '—'}</td></tr>))}</tbody></table></div>
        </section>
      )}
    </>
  )
}
