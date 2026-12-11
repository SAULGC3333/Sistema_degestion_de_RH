import { RefreshControl, ScrollView, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Alerta, Boton, Cargando } from '../../components/ui'
import { FichaEmpleado } from '../../components/FichaEmpleado'
import { useApp } from '../../context/AppContext'
import { api } from '../../lib/api'
import { usarCarga } from '../../lib/usarCarga'
import type { EmpleadoDetalle } from '../../lib/tipos'

export default function FichaPantalla() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { puede } = useApp()
  const { datos, cargando, error, reintentar, recargar, refrescando } = usarCarga(() => api.get<EmpleadoDetalle>(`/api/empleados/${id}`).then(r => r.data), [id])
  if (cargando) return <Cargando />
  if (error || !datos) return <View style={{ padding: 16 }}><Alerta texto={error ?? 'Empleado no encontrado'} onReintentar={reintentar} /></View>
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={refrescando} onRefresh={recargar} />}>
      <FichaEmpleado e={datos} />
      {puede('expedientes.ver') && <Boton icono="folder-open-outline" texto="Ver expediente y contratos" onPress={() => router.push({ pathname: '/expedientes', params: { empleado: String(datos.id) } })} />}
    </ScrollView>
  )
}
