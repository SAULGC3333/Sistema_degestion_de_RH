import { Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense, type ReactElement } from 'react'
import { useAuth } from './context/AuthContext'
import AppLayout from './layout/AppLayout'
import Login from './pages/Login'
import { Spinner } from './components/ui'
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Empleados = lazy(() => import('./pages/Empleados'))
const EmpleadoForm = lazy(() => import('./pages/EmpleadoForm'))
const EmpleadoDetalle = lazy(() => import('./pages/EmpleadoDetalle'))
const Expedientes = lazy(() => import('./pages/Expedientes'))
const Contratos = lazy(() => import('./pages/Contratos'))
const Movimientos = lazy(() => import('./pages/Movimientos'))
const Catalogos = lazy(() => import('./pages/Catalogos'))
const Reportes = lazy(() => import('./pages/Reportes'))
const Usuarios = lazy(() => import('./pages/Usuarios'))
const Auditoria = lazy(() => import('./pages/Auditoria'))
const Perfil = lazy(() => import('./pages/Perfil'))

/** Control de acceso en la interfaz (la autorización real se aplica siempre en el backend). */
function Protegida({ permiso, soloAdmin, children }: { permiso?: string; soloAdmin?: boolean; children: ReactElement }) {
  const { sesion, puede, esAdmin } = useAuth()
  if (!sesion) return <Navigate to="/login" replace />
  if ((permiso && !puede(permiso)) || (soloAdmin && !esAdmin)) return <Navigate to="/" replace />
  return children
}

function Inicio() {
  const { esPersonalRh, puede } = useAuth()
  if (!esPersonalRh) return <Navigate to="/mi-perfil" replace />
  return puede('dashboard.ver') ? <Dashboard /> : <Navigate to="/empleados" replace />
}

export default function App() {
  const { sesion } = useAuth()
  return (
    <Suspense fallback={<Spinner />}>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={sesion ? <AppLayout /> : <Navigate to="/login" replace />}>
        <Route index element={<Inicio />} />
        <Route path="empleados" element={<Protegida permiso="empleados.ver"><Empleados /></Protegida>} />
        <Route path="empleados/nuevo" element={<Protegida permiso="empleados.gestionar"><EmpleadoForm /></Protegida>} />
        <Route path="empleados/:id" element={<Protegida permiso="empleados.ver"><EmpleadoDetalle /></Protegida>} />
        <Route path="empleados/:id/editar" element={<Protegida permiso="empleados.gestionar"><EmpleadoForm /></Protegida>} />
        <Route path="expedientes" element={<Expedientes />} />
        <Route path="contratos" element={<Contratos />} />
        <Route path="movimientos" element={<Protegida permiso="movimientos.gestionar"><Movimientos /></Protegida>} />
        <Route path="catalogos" element={<Protegida permiso="empleados.ver"><Catalogos /></Protegida>} />
        <Route path="reportes" element={<Protegida permiso="reportes.generar"><Reportes /></Protegida>} />
        <Route path="usuarios" element={<Protegida soloAdmin><Usuarios /></Protegida>} />
        <Route path="auditoria" element={<Protegida permiso="auditoria.ver"><Auditoria /></Protegida>} />
        <Route path="mi-perfil" element={<Perfil />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </Suspense>
  )
}
