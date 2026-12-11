import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Stack, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AppProvider, useApp } from '../context/AppContext'
import { color } from '../lib/tema'

/** Redirige según el estado: sin servidor → configuración; sin sesión → login; con sesión → pestañas. */
function Guardia() {
  const { cargando, servidor, sesion } = useApp()
  const segmentos = useSegments()
  const router = useRouter()
  const raiz = segmentos[0] as string | undefined

  useEffect(() => {
    if (cargando) return
    if (!servidor) { if (raiz !== 'configurar-servidor') router.replace('/configurar-servidor') }
    else if (!sesion) { if (raiz !== 'login' && raiz !== 'configurar-servidor') router.replace('/login') }
    else if (raiz === 'login' || raiz === undefined) router.replace('/(tabs)/inicio')
  }, [cargando, servidor, sesion, raiz, router])

  if (cargando) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color={color.primario} /></View>
  return (
    <Stack screenOptions={{ headerTintColor: color.primarioOscuro, headerTitleStyle: { fontWeight: '700' }, contentStyle: { backgroundColor: color.fondo } }}>
      <Stack.Screen name="configurar-servidor" options={{ title: 'Servidor', headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="empleado/[id]" options={{ title: 'Ficha de empleado', headerBackTitle: 'Atrás' }} />
    </Stack>
  )
}

export default function RaizLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider><StatusBar style="dark" /><Guardia /></AppProvider>
    </SafeAreaProvider>
  )
}
