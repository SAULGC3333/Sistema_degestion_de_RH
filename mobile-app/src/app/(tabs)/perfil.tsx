import { Alert, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Alerta, Avatar, Boton, Cargando, Dato, Insignia, Tarjeta, Titulo } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { api } from '../../lib/api'
import { fecha, moneda } from '../../lib/formato'
import { usarCarga } from '../../lib/usarCarga'
import { color } from '../../lib/tema'
import type { EmpleadoDetalle } from '../../lib/tipos'

export default function Perfil() {
  const { sesion, servidor, cerrarSesion } = useApp()
  const router = useRouter()
  const { datos: e, cargando, error, reintentar } = usarCarga(() => sesion?.empleadoId ? api.get<EmpleadoDetalle>('/api/empleados/mi-perfil').then(r => r.data) : Promise.resolve(null), [sesion?.empleadoId])

  const salir = () => Alert.alert('Cerrar sesión', '¿Desea cerrar su sesión?', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Cerrar sesión', style: 'destructive', onPress: () => void cerrarSesion() }])

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Tarjeta estilo={{ alignItems: 'center' }}>
        <Avatar nombre={sesion?.nombreCompleto ?? ''} tam={76} />
        <Text style={{ fontSize: 20, fontWeight: '800', color: color.texto, marginTop: 10, textAlign: 'center' }}>{sesion?.nombreCompleto}</Text>
        <Text style={{ color: color.textoSuave, marginBottom: 8 }}>{sesion?.email}</Text>
        <Insignia texto={sesion?.rol ?? ''} tono="verde" />
      </Tarjeta>
      {cargando ? <Cargando /> : error ? <Alerta texto={error} onReintentar={reintentar} /> : e && (
        <>
          <Tarjeta><Titulo>Información personal</Titulo><Dato t="Nombre completo" v={e.nombreCompleto} /><Dato t="Fecha de nacimiento" v={fecha(e.fechaNacimiento)} /><Dato t="CURP" v={e.curp} /><Dato t="RFC" v={e.rfc} /></Tarjeta>
          <Tarjeta><Titulo>Información laboral</Titulo><Dato t="Número de empleado" v={e.numeroEmpleado} /><Dato t="Puesto" v={e.puesto} /><Dato t="Departamento" v={e.departamento} />
            <Dato t="Tipo de contrato" v={e.tipoContratoEtiqueta} /><Dato t="Fecha de ingreso" v={fecha(e.fechaIngreso)} /><Dato t="Salario mensual" v={moneda(e.salario)} /></Tarjeta>
          <Tarjeta><Titulo>Datos de contacto</Titulo><Dato t="Teléfono" v={e.telefono} /><Dato t="Correo electrónico" v={e.correo} /><Dato t="Domicilio" v={e.domicilio} />
            <Dato t="Contacto de emergencia" v={`${e.contactoEmergenciaNombre} · ${e.contactoEmergenciaTelefono}`} /></Tarjeta>
        </>)}
      <Tarjeta><Titulo>Conexión</Titulo><Dato t="Servidor" v={servidor} />
        <Boton tipo="secundario" icono="server-outline" texto="Cambiar servidor" onPress={() => router.push('/configurar-servidor')} /></Tarjeta>
      <View style={{ marginBottom: 24 }}><Boton tipo="peligro" icono="log-out-outline" texto="Cerrar sesión" onPress={salir} /></View>
    </ScrollView>
  )
}
