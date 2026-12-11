import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Alerta, Cargando, Insignia, Kpi, Tarjeta, Titulo, Vacio, tonoContrato } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { api } from '../../lib/api'
import { fecha, fechaHora } from '../../lib/formato'
import { usarCarga } from '../../lib/usarCarga'
import { color } from '../../lib/tema'
import type { Contrato, Dashboard, Expediente, Notificacion } from '../../lib/tipos'

export default function Inicio() {
  const { sesion, esPersonalRh } = useApp()
  const router = useRouter()
  const { datos, cargando, refrescando, error, recargar, reintentar } = usarCarga(async () => {
    const notificaciones = (await api.get<Notificacion[]>('/api/notificaciones', { params: { max: 8 } })).data
    if (esPersonalRh) return { notificaciones, dash: (await api.get<Dashboard>('/api/dashboard')).data, contratos: [] as Contrato[], faltantes: [] as string[] }
    const contratos = (await api.get<Contrato[]>('/api/contratos')).data
    const exp = (await api.get<Expediente>(`/api/empleados/${sesion!.empleadoId}/expediente`)).data
    return { notificaciones, dash: null, contratos, faltantes: exp.documentosFaltantes }
  }, [esPersonalRh])

  if (cargando) return <Cargando />
  if (error || !datos) return <View style={{ padding: 16 }}><Alerta texto={error ?? 'Sin datos'} onReintentar={reintentar} /></View>
  const { dash, notificaciones, contratos, faltantes } = datos

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={refrescando} onRefresh={recargar} tintColor={color.primario} />}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: color.texto }}>Hola, {sesion?.nombreCompleto.split(' ')[0]}</Text>
      <Text style={{ color: color.textoSuave, marginBottom: 16 }}>{sesion?.rol} · {new Date().toLocaleDateString('es-MX', { dateStyle: 'long' })}</Text>

      {dash && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <Kpi titulo="Empleados activos" valor={dash.empleadosActivos} icono="people" />
            <Kpi titulo="Empleados inactivos" valor={dash.empleadosInactivos} icono="person-remove" tono="#0369A1" />
            <Kpi titulo="Contrataciones del mes" valor={dash.nuevasContratacionesMes} icono="trending-up" />
            <Kpi titulo="Bajas del mes" valor={dash.bajasMes} icono="trending-down" tono="#D97706" />
          </View>
          <Tarjeta><Titulo>Próximos vencimientos</Titulo>
            {dash.contratosPorVencer.length === 0 ? <Text style={{ color: color.textoSuave }}>Sin contratos por vencer en 30 días.</Text> :
              dash.contratosPorVencer.slice(0, 5).map(c => (
                <View key={c.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: color.borde }}>
                  <View style={{ flex: 1 }}><Text style={{ fontWeight: '600', color: color.texto }}>{c.empleado}</Text><Text style={{ color: color.textoSuave, fontSize: 12 }}>{c.folio} · vence {fecha(c.fechaVencimiento)}</Text></View>
                  <Insignia texto={`${c.diasParaVencer} día(s)`} tono="ambar" /></View>))}</Tarjeta>
          <Tarjeta><Titulo accion={<Insignia texto={String(dash.totalDocumentacionPendiente)} tono="rojo" />}>Documentación pendiente</Titulo>
            {dash.documentacionPendiente.length === 0 ? <Text style={{ color: color.textoSuave }}>Todos los expedientes están completos.</Text> :
              dash.documentacionPendiente.slice(0, 5).map(p => (
                <View key={p.empleadoId} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: color.borde }}>
                  <Text style={{ fontWeight: '600', color: color.texto }} onPress={() => router.push({ pathname: '/expedientes', params: { empleado: String(p.empleadoId) } })}>{p.empleado}</Text>
                  <Text style={{ color: color.textoSuave, fontSize: 12 }}>Falta: {p.faltantes.join(', ')}</Text></View>))}</Tarjeta>
        </>
      )}

      {!dash && (
        <>
          {faltantes.length > 0 && <Alerta tipo="aviso" texto={`Documentación pendiente en su expediente: ${faltantes.join(', ')}.`} />}
          <Tarjeta><Titulo>Mis contratos</Titulo>
            {contratos.length === 0 ? <Text style={{ color: color.textoSuave }}>No tiene contratos registrados.</Text> : contratos.map(c => (
              <View key={c.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: color.borde }}>
                <View style={{ flex: 1 }}><Text style={{ fontWeight: '600', color: color.texto }}>{c.folio}</Text><Text style={{ color: color.textoSuave, fontSize: 12 }}>{c.tipoEtiqueta} · {c.fechaVencimiento ? `vence ${fecha(c.fechaVencimiento)}` : 'indefinido'}</Text></View>
                <Insignia texto={c.estado} tono={tonoContrato(c.estado)} /></View>))}</Tarjeta>
        </>
      )}

      <Tarjeta><Titulo>Notificaciones</Titulo>
        {notificaciones.length === 0 ? <Vacio icono="notifications-off-outline" titulo="Sin notificaciones" /> : notificaciones.map(n => (
          <View key={n.id} style={{ flexDirection: 'row', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: color.borde }}>
            <Ionicons name={n.tipo === 'advertencia' ? 'warning' : n.tipo === 'exito' ? 'checkmark-circle' : 'information-circle'} size={20} color={n.tipo === 'advertencia' ? color.aviso : color.primario} />
            <View style={{ flex: 1 }}><Text style={{ fontWeight: n.leida ? '500' : '700', color: color.texto }}>{n.titulo}</Text><Text style={{ color: color.textoSuave }}>{n.mensaje}</Text><Text style={{ color: color.textoTenue, fontSize: 11, marginTop: 2 }}>{fechaHora(n.fecha)}</Text></View></View>))}</Tarjeta>
    </ScrollView>
  )
}
