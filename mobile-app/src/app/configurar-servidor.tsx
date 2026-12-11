import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Alerta, Boton, Campo } from '../components/ui'
import { useApp } from '../context/AppContext'
import { normalizarUrl, probarServidor } from '../lib/api'
import { color } from '../lib/tema'

export default function ConfigurarServidor() {
  const { servidor, guardarServidor } = useApp()
  const router = useRouter()
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; msg: string } | null>(null)
  const [probando, setProbando] = useState(false)
  useEffect(() => { if (servidor) setTexto(servidor) }, [servidor])

  const validar = () => {
    const url = normalizarUrl(texto)
    if (!url) { setEstado({ tipo: 'error', msg: 'Escriba una dirección válida. Ejemplo: http://192.168.1.100:5100' }); return null }
    return url
  }
  const probar = async () => {
    const url = validar(); if (!url) return
    setProbando(true); setEstado(null)
    const ok = await probarServidor(url)
    setProbando(false)
    setEstado(ok ? { tipo: 'ok', msg: `Conexión exitosa con ${url}` } : { tipo: 'error', msg: 'No se pudo conectar. Verifique la IP, que el backend esté iniciado en el puerto 5100 y que el teléfono esté en la misma red Wi‑Fi.' })
  }
  const guardar = async () => {
    const url = validar(); if (!url) return
    await guardarServidor(url)
    if (router.canGoBack()) router.back(); else router.replace('/login')
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.fondo }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: 28 }}>
            <View style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: color.primario, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="server-outline" size={32} color="#fff" /></View>
            <Text style={{ fontSize: 24, fontWeight: '800', color: color.texto, marginTop: 14 }}>Conexión al servidor</Text>
            <Text style={{ color: color.textoSuave, textAlign: 'center', marginTop: 6 }}>Indique la dirección del backend de RH Manager en su red local.</Text>
          </View>
          <Campo etiqueta="Dirección del servidor" value={texto} onChangeText={t => { setTexto(t); setEstado(null) }} placeholder="http://192.168.1.100:5100"
            autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          {estado && <Alerta tipo={estado.tipo === 'ok' ? 'info' : 'error'} texto={estado.msg} />}
          <View style={{ gap: 10 }}>
            <Boton tipo="secundario" icono="pulse-outline" texto="Probar conexión" onPress={probar} cargando={probando} />
            <Boton texto="Guardar y continuar" onPress={guardar} />
          </View>
          <View style={{ marginTop: 28, padding: 14, backgroundColor: color.infoClaro, borderRadius: 10 }}>
            <Text style={{ color: color.info, fontWeight: '700', marginBottom: 4 }}>¿Cómo obtengo la IP?</Text>
            <Text style={{ color: color.info }}>En la computadora donde corre el backend ejecute «ipconfig» y use la dirección IPv4 del adaptador Wi‑Fi. Si omite el puerto se usará 5100.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
