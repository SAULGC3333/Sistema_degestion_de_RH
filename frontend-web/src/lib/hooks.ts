import { useCallback, useEffect, useRef, useState } from 'react'
import { mensajeError } from './api'

export function useCarga<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [datos, setDatos] = useState<T | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const fnRef = useRef(fn)
  fnRef.current = fn

  const recargar = useCallback(async () => {
    setCargando(true)
    setError(null)
    try { setDatos(await fnRef.current()) }
    catch (e) { setError(mensajeError(e)) }
    finally { setCargando(false) }
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void recargar() }, deps)
  return { datos, cargando, error, recargar, setDatos }
}

export function useDebounce<T>(valor: T, ms = 350): T {
  const [v, setV] = useState(valor)
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return v
}
