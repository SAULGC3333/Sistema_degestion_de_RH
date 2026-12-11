import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import clsx from 'clsx'

type Tipo = 'exito' | 'error' | 'info' | 'advertencia'
interface Toast { id: number; tipo: Tipo; mensaje: string }
interface ToastCtx { notificar: (tipo: Tipo, mensaje: string) => void }

const Ctx = createContext<ToastCtx | null>(null)
let contador = 0

const estilos: Record<Tipo, string> = {
  exito: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-red-200 bg-red-50 text-red-900',
  info: 'border-sky-200 bg-sky-50 text-sky-900',
  advertencia: 'border-amber-200 bg-amber-50 text-amber-900',
}
const iconos = { exito: CheckCircle2, error: XCircle, info: Info, advertencia: AlertTriangle }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const quitar = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), [])
  const notificar = useCallback((tipo: Tipo, mensaje: string) => {
    const id = ++contador
    setToasts(t => [...t, { id, tipo, mensaje }])
    setTimeout(() => quitar(id), tipo === 'error' ? 7000 : 4000)
  }, [quitar])
  const valor = useMemo(() => ({ notificar }), [notificar])

  return (
    <Ctx.Provider value={valor}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-full max-w-sm flex-col gap-2" aria-live="polite">
        {toasts.map(t => {
          const Icono = iconos[t.tipo]
          return (
            <div key={t.id} role="status" className={clsx('animate-slide-in pointer-events-auto flex items-start gap-3 rounded-lg border p-3 shadow-lg', estilos[t.tipo])}>
              <Icono className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="flex-1 text-sm">{t.mensaje}</p>
              <button onClick={() => quitar(t.id)} aria-label="Cerrar notificación" className="opacity-60 hover:opacity-100"><X className="h-4 w-4" /></button>
            </div>
          )
        })}
      </div>
    </Ctx.Provider>
  )
}

export function useToast() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useToast debe usarse dentro de ToastProvider')
  return c
}
