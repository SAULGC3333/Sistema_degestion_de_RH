import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { almacen, api, fijarServidor, fijarToken, registrarAlExpirar } from '../lib/api'
import type { Sesion } from '../lib/tipos'

interface Ctx {
  cargando: boolean
  servidor: string | null
  sesion: Sesion | null
  guardarServidor: (url: string) => Promise<void>
  iniciarSesion: (email: string, password: string) => Promise<void>
  cerrarSesion: () => Promise<void>
  puede: (permiso: string) => boolean
  esPersonalRh: boolean
}
const C = createContext<Ctx | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [cargando, setCargando] = useState(true)
  const [servidor, setServidor] = useState<string | null>(null)
  const [sesion, setSesion] = useState<Sesion | null>(null)

  const cerrarSesion = useCallback(async () => { fijarToken(null); await almacen.borrarSesion(); setSesion(null) }, [])

  useEffect(() => {
    registrarAlExpirar(() => { void cerrarSesion() })
    ;(async () => {
      try {
        const url = await almacen.leerServidor()
        if (url) { fijarServidor(url); setServidor(url) }
        const { token, sesion: s } = await almacen.leerSesion()
        if (url && token && s) {
          fijarToken(token); setSesion(JSON.parse(s) as Sesion)
          // Refresca rol y permisos; si el token expiró el interceptor cierra la sesión.
          api.get<Sesion>('/api/auth/me').then(r => setSesion(r.data)).catch(() => undefined)
        }
      } finally { setCargando(false) }
    })()
  }, [cerrarSesion])

  const guardarServidor = useCallback(async (url: string) => {
    await almacen.guardarServidor(url)
    if (url !== servidor) await cerrarSesion() // el token pertenece al servidor anterior
    fijarServidor(url); setServidor(url)
  }, [servidor, cerrarSesion])

  const iniciarSesion = useCallback(async (email: string, password: string) => {
    const r = await api.post<{ token: string; usuario: Sesion }>('/api/auth/login', { email: email.trim(), password })
    fijarToken(r.data.token)
    await almacen.guardarSesion(r.data.token, r.data.usuario)
    setSesion(r.data.usuario)
  }, [])

  const valor = useMemo<Ctx>(() => ({
    cargando, servidor, sesion, guardarServidor, iniciarSesion, cerrarSesion,
    puede: p => !!sesion?.permisos.includes(p),
    esPersonalRh: sesion?.rol === 'Administrador' || sesion?.rol === 'Recursos Humanos',
  }), [cargando, servidor, sesion, guardarServidor, iniciarSesion, cerrarSesion])
  return <C.Provider value={valor}>{children}</C.Provider>
}

export function useApp() {
  const c = useContext(C)
  if (!c) throw new Error('useApp fuera de AppProvider')
  return c
}
