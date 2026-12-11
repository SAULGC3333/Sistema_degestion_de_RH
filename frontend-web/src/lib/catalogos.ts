import { useEffect, useState } from 'react'
import { api } from './api'
import type { Catalogos, Departamento, Puesto } from './types'

let cacheCat: Catalogos | null = null

export function useCatalogos() {
  const [c, setC] = useState<Catalogos | null>(cacheCat)
  useEffect(() => {
    if (cacheCat) return
    api.get<Catalogos>('/api/catalogos').then(r => { cacheCat = r.data; setC(r.data) }).catch(() => undefined)
  }, [])
  return c
}

export function useDepartamentos(soloActivos = false) {
  const [d, setD] = useState<Departamento[]>([])
  useEffect(() => {
    api.get<Departamento[]>('/api/departamentos', { params: { soloActivos } }).then(r => setD(r.data)).catch(() => undefined)
  }, [soloActivos])
  return d
}

export function usePuestos(departamentoId?: number | null, soloActivos = true) {
  const [p, setP] = useState<Puesto[]>([])
  useEffect(() => {
    api.get<Puesto[]>('/api/puestos', { params: { departamentoId: departamentoId || undefined, soloActivos } }).then(r => setP(r.data)).catch(() => undefined)
  }, [departamentoId, soloActivos])
  return p
}
