import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Building2, FileSignature, FolderOpen, LayoutDashboard, LogOut, Menu, ShieldCheck, UserCircle, UserCog, Users, ArrowLeftRight, BarChart3, X, CheckCheck } from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { fechaHora, iniciales } from '../lib/format'
import type { Notificacion } from '../lib/types'

interface Item { a: string; texto: string; icono: typeof Users; visible: boolean }

function useMenu(): { grupo: string; items: Item[] }[] {
  const { puede, esAdmin, esPersonalRh } = useAuth()
  if (!esPersonalRh) {
    return [{ grupo: 'Mi información', items: [
      { a: '/mi-perfil', texto: 'Mi perfil', icono: UserCircle, visible: true },
      { a: '/expedientes', texto: 'Mi expediente', icono: FolderOpen, visible: true },
      { a: '/contratos', texto: 'Mis contratos', icono: FileSignature, visible: true },
    ] }]
  }
  return [
    { grupo: 'General', items: [
      { a: '/', texto: 'Dashboard', icono: LayoutDashboard, visible: puede('dashboard.ver') },
      { a: '/empleados', texto: 'Empleados', icono: Users, visible: puede('empleados.ver') },
      { a: '/expedientes', texto: 'Expedientes', icono: FolderOpen, visible: puede('expedientes.ver') },
      { a: '/contratos', texto: 'Contratos', icono: FileSignature, visible: puede('contratos.ver') },
      { a: '/movimientos', texto: 'Altas y bajas', icono: ArrowLeftRight, visible: puede('movimientos.gestionar') },
    ] },
    { grupo: 'Organización', items: [
      { a: '/catalogos', texto: 'Departamentos y puestos', icono: Building2, visible: puede('empleados.ver') },
      { a: '/reportes', texto: 'Reportes', icono: BarChart3, visible: puede('reportes.generar') },
    ] },
    { grupo: 'Administración', items: [
      { a: '/usuarios', texto: 'Usuarios y permisos', icono: UserCog, visible: esAdmin },
      { a: '/auditoria', texto: 'Auditoría', icono: ShieldCheck, visible: puede('auditoria.ver') },
    ] },
    { grupo: 'Cuenta', items: [{ a: '/mi-perfil', texto: 'Mi perfil', icono: UserCircle, visible: true }] },
  ]
}

function Campana() {
  const [abierto, setAbierto] = useState(false)
  const [lista, setLista] = useState<Notificacion[]>([])
  const ref = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  const noLeidas = lista.filter(n => !n.leida).length

  const cargar = () => api.get<Notificacion[]>('/api/notificaciones', { params: { max: 20 } }).then(r => setLista(r.data)).catch(() => undefined)
  useEffect(() => { void cargar(); const t = setInterval(cargar, 60000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAbierto(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const abrir = async (n: Notificacion) => {
    if (!n.leida) { await api.post(`/api/notificaciones/${n.id}/leer`); void cargar() }
    setAbierto(false)
    if (n.enlace) nav(n.enlace)
  }
  const marcarTodas = async () => { await api.post('/api/notificaciones/leer-todas'); void cargar() }

  return (
    <div ref={ref} className="relative">
      <button onClick={() => { setAbierto(!abierto); void cargar() }} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Notificaciones">
        <Bell className="h-5 w-5" />
        {noLeidas > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{noLeidas}</span>}
      </button>
      {abierto && (
        <div className="animate-slide-in absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-semibold text-slate-800">Notificaciones</p>
            {noLeidas > 0 && <button onClick={marcarTodas} className="flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"><CheckCheck className="h-3.5 w-3.5" />Marcar todas como leídas</button>}
          </div>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-auto">
            {lista.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-400">No tiene notificaciones</li>}
            {lista.map(n => (
              <li key={n.id}>
                <button onClick={() => abrir(n)} className={clsx('flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50', !n.leida && 'bg-brand-50/50')}>
                  <span className={clsx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.leida ? 'bg-transparent' : n.tipo === 'advertencia' ? 'bg-amber-500' : 'bg-brand-600')} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-800">{n.titulo}</span>
                    <span className="block text-sm text-slate-500">{n.mensaje}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">{fechaHora(n.fecha)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default function AppLayout() {
  const { sesion, cerrarSesion } = useAuth()
  const menu = useMenu()
  const [movil, setMovil] = useState(false)
  const loc = useLocation()
  useEffect(() => setMovil(false), [loc.pathname])

  const Barra = (
    <nav className="flex h-full flex-col bg-white" aria-label="Navegación principal">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">RH</div>
        <div><p className="font-semibold leading-tight text-slate-900">RH Manager</p><p className="text-xs text-slate-400">Gestión de personal</p></div>
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {menu.map(g => {
          const items = g.items.filter(i => i.visible)
          if (!items.length) return null
          return (
            <div key={g.grupo}>
              <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">{g.grupo}</p>
              <ul className="space-y-1">
                {items.map(i => (
                  <li key={i.a}>
                    <NavLink to={i.a} end={i.a === '/'} className={({ isActive }) => clsx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
                      isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')}>
                      <i.icono className="h-[18px] w-[18px]" />{i.texto}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
      <div className="border-t border-slate-200 p-3 text-center text-[11px] text-slate-400">Datos de demostración ficticios</div>
    </nav>
  )

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 lg:block">{Barra}</aside>
      {movil && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMovil(false)} />
          <div className="animate-slide-in absolute inset-y-0 left-0 w-72 shadow-2xl">
            {Barra}
            <button onClick={() => setMovil(false)} className="absolute right-3 top-4 rounded p-1 text-slate-400" aria-label="Cerrar menú"><X className="h-5 w-5" /></button>
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <button onClick={() => setMovil(true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Abrir menú"><Menu className="h-5 w-5" /></button>
          <div className="hidden text-sm text-slate-500 sm:block">{new Date().toLocaleDateString('es-MX', { dateStyle: 'full' })}</div>
          <div className="ml-auto flex items-center gap-2">
            <Campana />
            <div className="flex items-center gap-3 border-l border-slate-200 pl-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{iniciales(sesion?.nombreCompleto ?? '')}</div>
              <div className="hidden text-left leading-tight sm:block">
                <p className="max-w-40 truncate text-sm font-medium text-slate-800">{sesion?.nombreCompleto}</p>
                <p className="text-xs text-slate-500">{sesion?.rol}</p>
              </div>
              <button onClick={cerrarSesion} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600" aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut className="h-5 w-5" /></button>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8"><div className="mx-auto max-w-7xl"><Outlet /></div></main>
      </div>
    </div>
  )
}
