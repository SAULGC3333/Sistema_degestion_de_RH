import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, guardarSesion, leerSesionGuardada, limpiarSesion } from '../lib/api'
import type { Sesion } from '../lib/types'

interface AuthCtx {
  sesion: Sesion | null
  iniciarSesion: (email: string, password: string) => Promise<void>
  cerrarSesion: () => void
  puede: (permiso: string) => boolean
  esPersonalRh: boolean
  esAdmin: boolean
}

const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(() => leerSesionGuardada<Sesion>())

  const cerrarSesion = useCallback(() => { limpiarSesion(); setSesion(null) }, [])

  useEffect(() => {
    const alExpirar = () => setSesion(null)
    window.addEventListener('rh:sesion-expirada', alExpirar)
    return () => window.removeEventListener('rh:sesion-expirada', alExpirar)
  }, [])

  // Al recargar la página se refrescan rol y permisos desde el servidor.
  useEffect(() => {
    if (!sesion) return
    api.get<Sesion>('/api/auth/me').then(r => { setSesion(r.data); localStorage.setItem('rh.sesion', JSON.stringify(r.data)) }).catch(() => { /* el interceptor maneja el 401 */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const iniciarSesion = useCallback(async (email: string, password: string) => {
    const r = await api.post<{ token: string; usuario: Sesion }>('/api/auth/login', { email, password })
    guardarSesion(r.data.token, r.data.usuario)
    setSesion(r.data.usuario)
  }, [])

  const valor = useMemo<AuthCtx>(() => ({
    sesion, iniciarSesion, cerrarSesion,
    puede: p => !!sesion?.permisos.includes(p),
    esPersonalRh: sesion?.rol === 'Administrador' || sesion?.rol === 'Recursos Humanos',
    esAdmin: sesion?.rol === 'Administrador',
  }), [sesion, iniciarSesion, cerrarSesion])

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return c
}
