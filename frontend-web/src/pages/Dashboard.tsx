import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, CalendarClock, FileWarning, TrendingDown, TrendingUp, UserCheck, UserX } from 'lucide-react'
import { api } from '../lib/api'
import { useCarga } from '../lib/hooks'
import { fecha } from '../lib/format'
import type { Dashboard as Tipo } from '../lib/types'
import { EncabezadoPagina, ErrorAlerta, EstadoVacio, Insignia, Spinner, TarjetaKpi, tonoContrato } from '../components/ui'

// Colores de series: esmeralda (altas) y pizarra (bajas) con buen contraste entre sí y sobre blanco.
const COLOR_ALTAS = '#047857'
const COLOR_BAJAS = '#64748b'
const COLOR_BARRA = '#059669'

function BarrasHorizontales({ datos, alto }: { datos: { etiqueta: string; total: number }[]; alto: number }) {
  if (datos.length === 0) return <EstadoVacio titulo="Sin datos" />
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <BarChart data={datos} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
        <CartesianGrid horizontal={false} stroke="#e2e8f0" />
        <XAxis type="number" allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="etiqueta" width={130} tick={{ fill: '#334155', fontSize: 12 }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(v) => [`${v} empleado(s)`, 'Total']} />
        <Bar dataKey="total" fill={COLOR_BARRA} radius={[0, 4, 4, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export default function Dashboard() {
  const { datos: d, cargando, error, recargar } = useCarga(() => api.get<Tipo>('/api/dashboard').then(r => r.data))
  if (cargando) return <Spinner />
  if (error || !d) return <ErrorAlerta mensaje={error ?? 'No se pudo cargar el panel.'} onReintentar={recargar} />

  return (
    <>
      <EncabezadoPagina titulo="Panel de Recursos Humanos" descripcion="Indicadores calculados en tiempo real desde la base de datos." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaKpi titulo="Empleados activos" valor={d.empleadosActivos} icono={<UserCheck className="h-6 w-6" />} />
        <TarjetaKpi titulo="Empleados inactivos" valor={d.empleadosInactivos} icono={<UserX className="h-6 w-6" />} tono="azul" />
        <TarjetaKpi titulo="Nuevas contrataciones del mes" valor={d.nuevasContratacionesMes} icono={<TrendingUp className="h-6 w-6" />} />
        <TarjetaKpi titulo="Bajas del mes" valor={d.bajasMes} icono={<TrendingDown className="h-6 w-6" />} tono="ambar" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-3">
          <h2 className="font-semibold text-slate-900">Altas y bajas · últimos 6 meses</h2>
          <div className="mt-4">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={d.altasBajasSeisMeses} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="mes" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: '#f1f5f9' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                <Bar dataKey="altas" name="Altas" fill={COLOR_ALTAS} radius={[4, 4, 0, 0]} barSize={22} />
                <Bar dataKey="bajas" name="Bajas" fill={COLOR_BAJAS} radius={[4, 4, 0, 0]} barSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-5 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">Empleados por tipo de contrato</h2>
          <div className="mt-4"><BarrasHorizontales datos={d.porTipoContrato} alto={280} /></div>
        </section>
      </div>

      <section className="card mt-6 p-5">
        <h2 className="font-semibold text-slate-900">Empleados activos por departamento</h2>
        <div className="mt-4"><BarrasHorizontales datos={d.porDepartamento} alto={Math.max(200, d.porDepartamento.length * 36)} /></div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900"><CalendarClock className="h-5 w-5 text-amber-500" />Próximos vencimientos de contratos</h2>
            <Link to="/contratos" className="text-sm font-medium text-brand-700 hover:underline">Ver contratos</Link>
          </div>
          {d.contratosPorVencer.length === 0 ? <EstadoVacio titulo="Sin vencimientos próximos" descripcion="No hay contratos que venzan en los siguientes 30 días." /> : (
            <ul className="divide-y divide-slate-100">
              {d.contratosPorVencer.map(c => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0"><p className="truncate text-sm font-medium text-slate-800">{c.empleado}</p>
                    <p className="text-xs text-slate-500">{c.folio} · {c.tipoEtiqueta}</p></div>
                  <div className="text-right"><p className="text-sm text-slate-700">{fecha(c.fechaVencimiento)}</p>
                    <Insignia tono={tonoContrato(c.estado)}>{c.diasParaVencer === 0 ? 'Vence hoy' : `En ${c.diasParaVencer} día(s)`}</Insignia></div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900"><FileWarning className="h-5 w-5 text-red-500" />Documentación pendiente
              <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">{d.totalDocumentacionPendiente}</span></h2>
            <Link to="/expedientes" className="text-sm font-medium text-brand-700 hover:underline">Ver expedientes</Link>
          </div>
          {d.documentacionPendiente.length === 0 ? <EstadoVacio titulo="Expedientes completos" descripcion="Todos los empleados activos tienen su documentación." /> : (
            <ul className="divide-y divide-slate-100">
              {d.documentacionPendiente.map(p => (
                <li key={p.empleadoId}>
                  <Link to={`/expedientes?empleado=${p.empleadoId}`} className="flex items-start gap-3 px-5 py-3 hover:bg-slate-50">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <div className="min-w-0"><p className="text-sm font-medium text-slate-800">{p.empleado} <span className="font-normal text-slate-400">· {p.departamento}</span></p>
                      <p className="truncate text-xs text-slate-500">Falta: {p.faltantes.join(', ')}</p></div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
