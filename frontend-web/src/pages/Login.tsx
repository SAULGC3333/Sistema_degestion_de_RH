import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Loader2, Lock, Mail, ShieldCheck, Users, FileText } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { mensajeError } from '../lib/api'
import { reCorreo } from '../lib/validaciones'

const DEMO = import.meta.env.DEV
  ? [
      { rol: 'Administrador', email: 'admin@rhmanager.demo', pass: 'Admin#2026' },
      { rol: 'Recursos Humanos', email: 'rh@rhmanager.demo', pass: 'RH#2026' },
      { rol: 'Empleado', email: 'empleado@rhmanager.demo', pass: 'Empleado#2026' },
    ]
  : []

export default function Login() {
  const { sesion, iniciarSesion } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  if (sesion) return <Navigate to="/" replace />

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!reCorreo.test(email)) return setError('Ingrese un correo electrónico válido.')
    if (!password) return setError('Ingrese su contraseña.')
    setError(''); setCargando(true)
    try { await iniciarSesion(email.trim(), password) }
    catch (err) { setError(mensajeError(err)) }
    finally { setCargando(false) }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 font-bold ring-1 ring-white/30">RH</div>
          <span className="text-lg font-semibold">RH Manager</span>
        </div>
        <div>
          <h2 className="text-3xl font-semibold leading-tight">Gestione a su personal<br />en un solo lugar.</h2>
          <p className="mt-4 max-w-md text-emerald-100">Empleados, expedientes digitales, contratos y reportes conectados en la web y en su teléfono.</p>
          <ul className="mt-8 space-y-4 text-sm text-emerald-50">
            <li className="flex items-center gap-3"><Users className="h-5 w-5 text-emerald-300" /> Altas, bajas e historial laboral</li>
            <li className="flex items-center gap-3"><FileText className="h-5 w-5 text-emerald-300" /> Expedientes y contratos en PDF</li>
            <li className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-emerald-300" /> Acceso seguro por roles</li>
          </ul>
        </div>
        <div className="text-xs text-emerald-200/80">
          <p className="text-sm font-medium text-white">Desarrollado por Saul Guzman Castillo</p>
          <p className="mt-1">12 de agosto – 6 de diciembre de 2026</p>
          <p className="mt-1">Proyecto de portafolio · todos los datos son ficticios</p>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 font-bold text-white">RH</div></div>
          <h1 className="text-2xl font-semibold text-slate-900">Iniciar sesión</h1>
          <p className="mt-1 text-sm text-slate-500">Ingrese con su correo y contraseña institucional.</p>

          <form onSubmit={enviar} className="mt-8 space-y-5" noValidate>
            <div>
              <label className="label" htmlFor="email">Correo electrónico</label>
              <div className="relative"><Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input id="email" type="email" autoComplete="username" className="input pl-9" value={email} onChange={e => setEmail(e.target.value)} placeholder="usuario@empresa.mx" /></div>
            </div>
            <div>
              <label className="label" htmlFor="password">Contraseña</label>
              <div className="relative"><Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input id="password" type="password" autoComplete="current-password" className="input pl-9" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" /></div>
            </div>
            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            <button className="btn-primary w-full py-2.5" disabled={cargando}>{cargando && <Loader2 className="h-4 w-4 animate-spin" />}Entrar</button>
          </form>

          {DEMO.length > 0 && (
            <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Usuarios de demostración (solo desarrollo)</p>
              <div className="space-y-2">
                {DEMO.map(d => (
                  <button key={d.email} type="button" onClick={() => { setEmail(d.email); setPassword(d.pass) }}
                    className="flex w-full items-center justify-between rounded-lg bg-white px-3 py-2 text-left text-sm ring-1 ring-slate-200 hover:ring-brand-600">
                    <span className="font-medium text-slate-700">{d.rol}</span><span className="text-xs text-slate-400">{d.email}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="mt-8 text-center text-xs text-slate-400 lg:hidden">Desarrollado por Saul Guzman Castillo · 12 ago – 6 dic 2026</p>
        </div>
      </div>
    </div>
  )
}
