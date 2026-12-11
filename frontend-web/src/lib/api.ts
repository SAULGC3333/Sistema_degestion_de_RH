import axios, { AxiosError } from 'axios'

export const API_URL: string = import.meta.env.VITE_API_URL ?? `http://${window.location.hostname}:5100`

const CLAVE_SESION = 'rh.sesion'
const CLAVE_TOKEN = 'rh.token'

export const api = axios.create({ baseURL: API_URL, timeout: 30000 })

export function guardarSesion(token: string, usuario: unknown) {
  localStorage.setItem(CLAVE_TOKEN, token)
  localStorage.setItem(CLAVE_SESION, JSON.stringify(usuario))
}
export function limpiarSesion() {
  localStorage.removeItem(CLAVE_TOKEN)
  localStorage.removeItem(CLAVE_SESION)
}
export function leerSesionGuardada<T>(): T | null {
  try {
    const raw = localStorage.getItem(CLAVE_SESION)
    return raw && localStorage.getItem(CLAVE_TOKEN) ? (JSON.parse(raw) as T) : null
  } catch { return null }
}

api.interceptors.request.use(cfg => {
  const t = localStorage.getItem(CLAVE_TOKEN)
  if (t) cfg.headers.Authorization = `Bearer ${t}`
  return cfg
})

// Sesión expirada: se limpia y se avisa a la aplicación para volver al login.
api.interceptors.response.use(
  r => r,
  (e: AxiosError) => {
    const url = e.config?.url ?? ''
    if (e.response?.status === 401 && !url.includes('/auth/login')) {
      limpiarSesion()
      window.dispatchEvent(new Event('rh:sesion-expirada'))
    }
    return Promise.reject(e)
  },
)

interface Problema { title?: string; detail?: string; errors?: Record<string, string[]> }

/** Convierte cualquier error de red/HTTP en un mensaje legible en español. */
export function mensajeError(e: unknown): string {
  if (axios.isAxiosError(e)) {
    if (!e.response) return 'No se pudo conectar con el servidor. Verifique que el backend esté en ejecución.'
    const d = e.response.data as Problema | Blob | undefined
    if (d && !(d instanceof Blob)) {
      if (d.errors) {
        const msgs = Object.values(d.errors).flat()
        if (msgs.length) return msgs.join(' ')
      }
      if (d.detail) return d.detail
      if (d.title) return d.title
    }
    if (e.response.status === 403) return 'No tiene permiso para realizar esta acción.'
    if (e.response.status === 404) return 'El recurso solicitado no existe.'
    return `Error ${e.response.status} al procesar la solicitud.`
  }
  return e instanceof Error ? e.message : 'Ocurrió un error inesperado.'
}

/** Descarga (o abre en una pestaña nueva) un archivo protegido enviando el token JWT. */
export async function obtenerArchivo(url: string, params?: Record<string, unknown>) {
  const r = await api.get<Blob>(url, { params, responseType: 'blob' })
  const cd = (r.headers['content-disposition'] as string | undefined) ?? ''
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)
  return { blob: r.data, nombre: m ? decodeURIComponent(m[1]) : 'archivo' }
}

export async function descargar(url: string, nombreSugerido?: string, params?: Record<string, unknown>) {
  const { blob, nombre } = await obtenerArchivo(url, params)
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = nombreSugerido ?? nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 10000)
}

export async function abrirEnPestana(url: string) {
  const { blob } = await obtenerArchivo(url, { enLinea: true })
  const href = URL.createObjectURL(blob)
  window.open(href, '_blank', 'noopener')
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}
