const fmtMoneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })

export const moneda = (n: number | null | undefined) => (n == null ? '—' : fmtMoneda.format(n))

/** Convierte 'yyyy-MM-dd' (o ISO) a dd/MM/yyyy sin desfases de zona horaria. */
export function fecha(v: string | null | undefined): string {
  if (!v) return '—'
  const [y, m, d] = v.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export function fechaHora(v: string | null | undefined): string {
  if (!v) return '—'
  const d = new Date(v.endsWith('Z') || v.includes('+') ? v : v + 'Z')
  return d.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
}

export const hoyIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function tamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export const iniciales = (nombre: string) =>
  nombre.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('')
