import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Pencil, Plus, UserCheck, UserX, Users } from 'lucide-react'
import { api, mensajeError } from '../lib/api'
import { useDebounce, useCarga } from '../lib/hooks'
import { useDepartamentos, usePuestos } from '../lib/catalogos'
import { fecha, hoyIso } from '../lib/format'
import type { EmpleadoLista, Pagina } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { CajaBusqueda, Campo, EncabezadoPagina, ErrorAlerta, EstadoVacio, Insignia, Modal, Paginacion, Spinner, tonoEstadoLaboral } from '../components/ui'

const TAMANO = 15

export default function Empleados() {
  const { puede } = useAuth()
  const { notificar } = useToast()
  const [busqueda, setBusqueda] = useState('')
  const [depto, setDepto] = useState('')
  const [puesto, setPuesto] = useState('')
  const [estado, setEstado] = useState('')
  const [pagina, setPagina] = useState(1)
  const q = useDebounce(busqueda)
  const deptos = useDepartamentos()
  const puestos = usePuestos(depto ? Number(depto) : null, false)

  const { datos, cargando, error, recargar } = useCarga(
    () => api.get<Pagina<EmpleadoLista>>('/api/empleados', { params: { busqueda: q || undefined, departamentoId: depto || undefined, puestoId: puesto || undefined, estado: estado || undefined, pagina, tamano: TAMANO } }).then(r => r.data),
    [q, depto, puesto, estado, pagina])

  const [baja, setBaja] = useState<EmpleadoLista | null>(null)
  const [reactivar, setReactivar] = useState<EmpleadoLista | null>(null)
  const [motivo, setMotivo] = useState('')
  const [obs, setObs] = useState('')
  const [fechaMov, setFechaMov] = useState(hoyIso())
  const [ocupado, setOcupado] = useState(false)
  const gestionar = puede('empleados.gestionar')

  const cerrar = () => { setBaja(null); setReactivar(null); setMotivo(''); setObs(''); setFechaMov(hoyIso()) }
  const confirmar = async () => {
    setOcupado(true)
    try {
      if (baja) {
        if (!motivo.trim()) { notificar('error', 'Indique el motivo de la baja.'); return }
        await api.post(`/api/empleados/${baja.id}/desactivar`, { fecha: fechaMov, motivo, observaciones: obs || null })
        notificar('exito', `Se desactivó a ${baja.nombreCompleto}.`)
      } else if (reactivar) {
        await api.post(`/api/empleados/${reactivar.id}/reactivar`, { fecha: fechaMov, observaciones: obs || null })
        notificar('exito', `Se reactivó a ${reactivar.nombreCompleto}.`)
      }
      cerrar(); void recargar()
    } catch (e) { notificar('error', mensajeError(e)) } finally { setOcupado(false) }
  }

  return (
    <>
      <EncabezadoPagina titulo="Empleados" descripcion="Consulta y administración del personal."
        acciones={gestionar && <Link to="/empleados/nuevo" className="btn-primary"><Plus className="h-4 w-4" />Registrar empleado</Link>} />

      <div className="card">
        <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-4">
          <CajaBusqueda className="md:col-span-1" valor={busqueda} onCambio={v => { setBusqueda(v); setPagina(1) }} placeholder="Nombre, número o CURP" />
          <select className="input" aria-label="Departamento" value={depto} onChange={e => { setDepto(e.target.value); setPuesto(''); setPagina(1) }}>
            <option value="">Todos los departamentos</option>{deptos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
          <select className="input" aria-label="Puesto" value={puesto} onChange={e => { setPuesto(e.target.value); setPagina(1) }}>
            <option value="">Todos los puestos</option>{puestos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
          <select className="input" aria-label="Estado" value={estado} onChange={e => { setEstado(e.target.value); setPagina(1) }}>
            <option value="">Todos los estados</option><option value="Activo">Activos</option><option value="Inactivo">Inactivos</option>
          </select>
        </div>

        {cargando && !datos ? <Spinner /> : error ? <div className="p-4"><ErrorAlerta mensaje={error} onReintentar={recargar} /></div> :
          datos && datos.elementos.length === 0 ? <EstadoVacio icono={<Users className="h-10 w-10" />} titulo="No se encontraron empleados" descripcion="Pruebe con otros filtros o términos de búsqueda." /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead className="bg-slate-50"><tr><th className="th">No.</th><th className="th">Empleado</th><th className="th">Departamento</th><th className="th">Puesto</th><th className="th">Contrato</th><th className="th">Ingreso</th><th className="th">Estado</th><th className="th text-right">Acciones</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {datos?.elementos.map(e => (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="td whitespace-nowrap font-mono text-xs">{e.numeroEmpleado}</td>
                      <td className="td"><Link to={`/empleados/${e.id}`} className="font-medium text-slate-900 hover:text-brand-700">{e.nombreCompleto}</Link><div className="text-xs text-slate-400">{e.correo}</div></td>
                      <td className="td">{e.departamento}</td><td className="td">{e.puesto}</td><td className="td">{e.tipoContratoEtiqueta}</td>
                      <td className="td whitespace-nowrap">{fecha(e.fechaIngreso)}</td>
                      <td className="td"><Insignia tono={tonoEstadoLaboral(e.estado)}>{e.estado}</Insignia></td>
                      <td className="td"><div className="flex justify-end gap-1">
                        {gestionar && <Link to={`/empleados/${e.id}/editar`} className="btn-ghost" title="Editar" aria-label={`Editar a ${e.nombreCompleto}`}><Pencil className="h-4 w-4" /></Link>}
                        {gestionar && (e.estado === 'Activo'
                          ? <button className="btn-ghost text-red-600" title="Desactivar" aria-label={`Desactivar a ${e.nombreCompleto}`} onClick={() => setBaja(e)}><UserX className="h-4 w-4" /></button>
                          : <button className="btn-ghost text-emerald-700" title="Reactivar" aria-label={`Reactivar a ${e.nombreCompleto}`} onClick={() => setReactivar(e)}><UserCheck className="h-4 w-4" /></button>)}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {datos && datos.total > 0 && <Paginacion pagina={pagina} total={datos.total} tamano={TAMANO} onCambiar={setPagina} />}
      </div>

      <Modal abierto={!!baja || !!reactivar} onCerrar={cerrar} titulo={baja ? 'Desactivar empleado' : 'Reactivar empleado'}
        pie={<><button className="btn-secondary" onClick={cerrar} disabled={ocupado}>Cancelar</button>
          <button className={baja ? 'btn-danger' : 'btn-primary'} onClick={confirmar} disabled={ocupado}>{ocupado && <Loader2 className="h-4 w-4 animate-spin" />}{baja ? 'Registrar baja' : 'Reactivar'}</button></>}>
        <p className="mb-4 text-sm text-slate-600">{baja ? 'Se registrará una baja en el historial laboral. El expediente y los documentos se conservan.' : 'Se registrará un reingreso con el mismo puesto, departamento y salario.'} <strong>{(baja ?? reactivar)?.nombreCompleto}</strong></p>
        <div className="space-y-4">
          <Campo etiqueta={baja ? 'Fecha de baja' : 'Fecha de reingreso'}><input type="date" className="input" value={fechaMov} onChange={e => setFechaMov(e.target.value)} /></Campo>
          {baja && <Campo etiqueta="Motivo" requerido><input className="input" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej. Renuncia voluntaria" maxLength={200} /></Campo>}
          <Campo etiqueta="Observaciones"><textarea className="input" rows={2} value={obs} onChange={e => setObs(e.target.value)} maxLength={500} /></Campo>
        </div>
      </Modal>
    </>
  )
}
