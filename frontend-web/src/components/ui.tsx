import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../lib/api'
import { useDebounce } from '../lib/hooks'
import type { EmpleadoLista, Pagina } from '../lib/types'

export function Spinner({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500" role="status">
      <Loader2 className="h-5 w-5 animate-spin text-brand-600" /> {texto}
    </div>
  )
}

export function ErrorAlerta({ mensaje, onReintentar }: { mensaje: string; onReintentar?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="flex-1">{mensaje}</div>
      {onReintentar && <button className="font-medium underline" onClick={onReintentar}>Reintentar</button>}
    </div>
  )
}

export function EstadoVacio({ titulo, descripcion, icono }: { titulo: string; descripcion?: string; icono?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icono && <div className="text-slate-300">{icono}</div>}
      <p className="font-medium text-slate-700">{titulo}</p>
      {descripcion && <p className="max-w-sm text-sm text-slate-500">{descripcion}</p>}
    </div>
  )
}

export function EncabezadoPagina({ titulo, descripcion, acciones }: { titulo: string; descripcion?: string; acciones?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-slate-500">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  )
}

const tonos = {
  verde: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  gris: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  ambar: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  rojo: 'bg-red-50 text-red-700 ring-red-600/20',
  azul: 'bg-sky-50 text-sky-700 ring-sky-600/20',
}
export type Tono = keyof typeof tonos

export function Insignia({ tono = 'gris', children }: { tono?: Tono; children: ReactNode }) {
  return <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', tonos[tono])}>{children}</span>
}

export const tonoEstadoLaboral = (e: string): Tono => (e === 'Activo' ? 'verde' : 'gris')
export const tonoValidacion = (e: string): Tono => (e === 'Validado' ? 'verde' : e === 'Rechazado' ? 'rojo' : 'ambar')
export const tonoContrato = (e: string): Tono =>
  e === 'Vigente' ? 'verde' : e === 'Por vencer' ? 'ambar' : e === 'Vencido' ? 'rojo' : 'gris'

export function TarjetaKpi({ titulo, valor, icono, detalle, tono = 'verde' }: { titulo: string; valor: ReactNode; icono: ReactNode; detalle?: string; tono?: 'verde' | 'azul' | 'ambar' | 'rojo' }) {
  const fondo = { verde: 'bg-emerald-50 text-emerald-600', azul: 'bg-sky-50 text-sky-600', ambar: 'bg-amber-50 text-amber-600', rojo: 'bg-red-50 text-red-600' }[tono]
  return (
    <div className="card flex items-center gap-4 p-5">
      <div className={clsx('flex h-12 w-12 shrink-0 items-center justify-center rounded-xl', fondo)}>{icono}</div>
      <div className="min-w-0">
        <p className="text-sm leading-tight text-slate-500">{titulo}</p>
        <p className="text-2xl font-semibold text-slate-900">{valor}</p>
        {detalle && <p className="truncate text-xs text-slate-400">{detalle}</p>}
      </div>
    </div>
  )
}

export function Campo({ etiqueta, error, children, requerido, ayuda, className }: { etiqueta: string; error?: string; children: ReactNode; requerido?: boolean; ayuda?: string; className?: string }) {
  return (
    <div className={className}>
      <label className="label">{etiqueta}{requerido && <span className="text-red-500"> *</span>}</label>
      {children}
      {ayuda && !error && <p className="mt-1 text-xs text-slate-400">{ayuda}</p>}
      {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    </div>
  )
}

export function Modal({ abierto, titulo, onCerrar, children, ancho = 'max-w-lg', pie }: { abierto: boolean; titulo: string; onCerrar: () => void; children: ReactNode; ancho?: string; pie?: ReactNode }) {
  useEffect(() => {
    if (!abierto) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [abierto, onCerrar])
  if (!abierto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8" onMouseDown={e => e.target === e.currentTarget && onCerrar()}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className={clsx('animate-slide-in my-auto w-full rounded-xl bg-white shadow-2xl', ancho)}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">{titulo}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {pie && <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 rounded-b-xl">{pie}</div>}
      </div>
    </div>
  )
}

export function Confirmar({ abierto, titulo, mensaje, textoConfirmar = 'Confirmar', peligro, ocupado, onConfirmar, onCerrar }: {
  abierto: boolean; titulo: string; mensaje: ReactNode; textoConfirmar?: string; peligro?: boolean; ocupado?: boolean; onConfirmar: () => void; onCerrar: () => void
}) {
  return (
    <Modal abierto={abierto} titulo={titulo} onCerrar={onCerrar} ancho="max-w-md"
      pie={<>
        <button className="btn-secondary" onClick={onCerrar} disabled={ocupado}>Cancelar</button>
        <button className={peligro ? 'btn-danger' : 'btn-primary'} onClick={onConfirmar} disabled={ocupado}>
          {ocupado && <Loader2 className="h-4 w-4 animate-spin" />}{textoConfirmar}
        </button>
      </>}>
      <div className="text-sm text-slate-600">{mensaje}</div>
    </Modal>
  )
}

export function Paginacion({ pagina, total, tamano, onCambiar }: { pagina: number; total: number; tamano: number; onCambiar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / tamano))
  const desde = total === 0 ? 0 : (pagina - 1) * tamano + 1
  const hasta = Math.min(total, pagina * tamano)
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
      <span>Mostrando {desde}–{hasta} de {total}</span>
      <div className="flex items-center gap-1">
        <button className="btn-ghost" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)} aria-label="Página anterior"><ChevronLeft className="h-4 w-4" /></button>
        <span className="px-2">Página {pagina} de {paginas}</span>
        <button className="btn-ghost" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)} aria-label="Página siguiente"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  )
}

export function CajaBusqueda({ valor, onCambio, placeholder = 'Buscar…', className }: { valor: string; onCambio: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={clsx('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input className="input pl-9" value={valor} onChange={e => onCambio(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  )
}

/** Selector de empleado con búsqueda en el servidor (nombre, número o CURP). */
export function SelectorEmpleado({ valor, onCambio, estado, placeholder = 'Buscar empleado por nombre o número…', deshabilitado, etiquetaInicial }: {
  valor: number | null; onCambio: (id: number | null, e?: EmpleadoLista) => void; estado?: 'Activo' | 'Inactivo'; placeholder?: string; deshabilitado?: boolean; etiquetaInicial?: string
}) {
  const [texto, setTexto] = useState(etiquetaInicial ?? '')
  const [abierto, setAbierto] = useState(false)
  const [resultados, setResultados] = useState<EmpleadoLista[]>([])
  const [buscando, setBuscando] = useState(false)
  const busqueda = useDebounce(texto, 300)
  const contenedor = useRef<HTMLDivElement>(null)

  useEffect(() => { if (etiquetaInicial) setTexto(etiquetaInicial) }, [etiquetaInicial])

  useEffect(() => {
    if (!abierto) return
    let cancelado = false
    setBuscando(true)
    api.get<Pagina<EmpleadoLista>>('/api/empleados', { params: { busqueda: valor ? undefined : busqueda || undefined, estado, tamano: 8 } })
      .then(r => { if (!cancelado) setResultados(r.data.elementos) })
      .catch(() => { if (!cancelado) setResultados([]) })
      .finally(() => { if (!cancelado) setBuscando(false) })
    return () => { cancelado = true }
  }, [busqueda, abierto, estado, valor])

  useEffect(() => {
    const h = (e: MouseEvent) => { if (!contenedor.current?.contains(e.target as Node)) setAbierto(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  return (
    <div ref={contenedor} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input className="input pl-9 pr-8" value={texto} disabled={deshabilitado} placeholder={placeholder}
          onFocus={() => setAbierto(true)}
          onChange={e => { setTexto(e.target.value); setAbierto(true); if (valor) onCambio(null) }} />
        {valor && !deshabilitado && (
          <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Quitar selección"
            onClick={() => { setTexto(''); onCambio(null) }}><X className="h-4 w-4" /></button>
        )}
      </div>
      {abierto && !deshabilitado && (
        <ul className="absolute z-30 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {buscando && <li className="px-3 py-2 text-sm text-slate-400">Buscando…</li>}
          {!buscando && resultados.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">Sin resultados</li>}
          {resultados.map(e => (
            <li key={e.id}>
              <button type="button" className="flex w-full flex-col px-3 py-2 text-left hover:bg-brand-50"
                onClick={() => { onCambio(e.id, e); setTexto(`${e.numeroEmpleado} · ${e.nombreCompleto}`); setAbierto(false) }}>
                <span className="text-sm font-medium text-slate-800">{e.nombreCompleto}</span>
                <span className="text-xs text-slate-500">{e.numeroEmpleado} · {e.departamento} · {e.puesto}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
