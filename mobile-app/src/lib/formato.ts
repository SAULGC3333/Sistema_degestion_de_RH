const mx = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
export const moneda = (n: number | null | undefined) => (n == null ? '—' : mx.format(n))

export function fecha(v: string | null | undefined): string {
  if (!v) return '—'
  const [y, m, d] = v.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}
export function fechaHora(v: string): string {
  const d = new Date(v.endsWith('Z') || v.includes('+') ? v : v + 'Z')
  return d.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
}
export const iniciales = (n: string) => n.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('')
export function tamano(b: number) { return b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB` }
