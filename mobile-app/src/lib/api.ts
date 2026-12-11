import axios, { isAxiosError } from 'axios'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

const K_URL = 'rh.servidor'
const K_TOKEN = 'rh.token'
const K_SESION = 'rh.sesion'

export const api = axios.create({ timeout: 20000 })
let token: string | null = null
let alExpirar: (() => void) | null = null

export const registrarAlExpirar = (fn: () => void) => { alExpirar = fn }
export const fijarServidor = (url: string | null) => { api.defaults.baseURL = url ?? undefined }
export const obtenerServidor = () => api.defaults.baseURL ?? null
export const fijarToken = (t: string | null) => { token = t }
export const obtenerToken = () => token

api.interceptors.request.use(c => { if (token) c.headers.Authorization = `Bearer ${token}`; return c })
api.interceptors.response.use(r => r, e => {
  if (isAxiosError(e) && e.response?.status === 401 && !String(e.config?.url).includes('/auth/login')) alExpirar?.()
  return Promise.reject(e)
})

// SecureStore no existe en web; se usa AsyncStorage como alternativa solo allí.
const seguro = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
}

export const almacen = {
  leerServidor: () => AsyncStorage.getItem(K_URL),
  guardarServidor: (u: string) => AsyncStorage.setItem(K_URL, u),
  leerSesion: async () => ({ token: await seguro.get(K_TOKEN), sesion: await AsyncStorage.getItem(K_SESION) }),
  guardarSesion: async (t: string, s: unknown) => { await seguro.set(K_TOKEN, t); await AsyncStorage.setItem(K_SESION, JSON.stringify(s)) },
  borrarSesion: async () => { await seguro.del(K_TOKEN); await AsyncStorage.removeItem(K_SESION) },
}

/** Normaliza lo que escribe el usuario: agrega http:// y el puerto 5100 si faltan. */
export function normalizarUrl(entrada: string): string | null {
  let u = entrada.trim().replace(/\/+$/, '')
  if (!u) return null
  if (!/^https?:\/\//i.test(u)) u = `http://${u}`
  try {
    const p = new URL(u)
    if (!p.hostname) return null
    if (!p.port && p.protocol === 'http:') p.port = '5100'
    return `${p.protocol}//${p.host}`
  } catch { return null }
}

export async function probarServidor(url: string): Promise<boolean> {
  try { const r = await axios.get(`${url}/api/salud`, { timeout: 6000 }); return r.data?.estado === 'ok' }
  catch { return false }
}

export function mensajeError(e: unknown): string {
  if (isAxiosError(e)) {
    if (!e.response) return 'No se pudo conectar con el servidor. Verifique la dirección y que el teléfono esté en la misma red.'
    const d = e.response.data as { detail?: string; title?: string; errors?: Record<string, string[]> } | undefined
    if (d?.errors) { const m = Object.values(d.errors).flat(); if (m.length) return m.join(' ') }
    if (d?.detail) return d.detail
    if (e.response.status === 403) return 'No tiene permiso para realizar esta acción.'
    return d?.title ?? `Error ${e.response.status}`
  }
  return e instanceof Error ? e.message : 'Ocurrió un error inesperado.'
}
