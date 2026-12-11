import { useCallback, useEffect, useRef, useState } from 'react'
import { mensajeError } from './api'

export function usarCarga<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [datos, setDatos] = useState<T | null>(null)
  const [cargando, setCargando] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef(fn); ref.current = fn

  const cargar = useCallback(async (suave = false) => {
    if (suave) setRefrescando(true); else setCargando(true)
    setError(null)
    try { setDatos(await ref.current()) } catch (e) { setError(mensajeError(e)) }
    finally { setCargando(false); setRefrescando(false) }
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void cargar() }, deps)
  return { datos, cargando, refrescando, error, recargar: () => cargar(true), reintentar: () => cargar(false) }
}
