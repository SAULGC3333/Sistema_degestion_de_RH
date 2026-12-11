import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Alerta, Boton, Campo } from '../components/ui'
import { useApp } from '../context/AppContext'
import { mensajeError } from '../lib/api'
import { color } from '../lib/tema'

export default function Login() {
  const { iniciarSesion, servidor } = useApp()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const entrar = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Ingrese un correo electrónico válido.')
    if (!password) return setError('Ingrese su contraseña.')
    setError(''); setCargando(true)
    try { await iniciarSesion(email, password) } catch (e) { setError(mensajeError(e)) } finally { setCargando(false) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.fondo }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: 32 }}>
            <View style={{ width: 68, height: 68, borderRadius: 20, backgroundColor: color.primario, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>RH</Text></View>
            <Text style={{ fontSize: 26, fontWeight: '800', color: color.texto, marginTop: 14 }}>RH Manager</Text>
            <Text style={{ color: color.textoSuave, marginTop: 4 }}>Inicie sesión para continuar</Text>
          </View>
          <Campo etiqueta="Correo electrónico" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="usuario@empresa.mx" textContentType="username" />
          <Campo etiqueta="Contraseña" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" textContentType="password" onSubmitEditing={entrar} />
          {!!error && <Alerta texto={error} />}
          <Boton texto="Entrar" onPress={entrar} cargando={cargando} />
          <Pressable onPress={() => router.push('/configurar-servidor')} style={{ marginTop: 22, alignItems: 'center' }}>
            <Text style={{ color: color.textoTenue, fontSize: 12 }}>Servidor: {servidor}</Text>
            <Text style={{ color: color.primarioOscuro, fontWeight: '600', marginTop: 4 }}>Cambiar servidor</Text>
          </Pressable>
          <View style={{ marginTop: 28, alignItems: 'center' }}>
            <Text style={{ color: color.textoSuave, fontSize: 12, fontWeight: '600' }}>Desarrollado por Saul Guzman Castillo</Text>
            <Text style={{ color: color.textoTenue, fontSize: 11, marginTop: 2 }}>12 de agosto – 6 de diciembre de 2026</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
