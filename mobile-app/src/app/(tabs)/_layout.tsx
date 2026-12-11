import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import type { ColorValue } from 'react-native'
import { useApp } from '../../context/AppContext'
import { color } from '../../lib/tema'

type Icono = keyof typeof Ionicons.glyphMap
const icono = (n: Icono, nf: Icono) => ({ color: c, focused, size }: { color: ColorValue; focused: boolean; size: number }) => <Ionicons name={focused ? n : nf} size={size} color={c as string} />

export default function TabsLayout() {
  const { esPersonalRh } = useApp()
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: color.primario, tabBarInactiveTintColor: color.textoTenue,
      headerStyle: { backgroundColor: '#fff' }, headerTitleStyle: { fontWeight: '700', color: color.texto }, headerShadowVisible: false,
      tabBarStyle: { borderTopColor: color.borde }, tabBarLabelStyle: { fontWeight: '600', fontSize: 11 },
    }}>
      <Tabs.Screen name="inicio" options={{ title: 'Inicio', tabBarIcon: icono('home', 'home-outline') }} />
      <Tabs.Screen name="empleados" options={{ title: esPersonalRh ? 'Empleados' : 'Mi ficha', tabBarIcon: icono('people', 'people-outline') }} />
      <Tabs.Screen name="expedientes" options={{ title: 'Expedientes', tabBarIcon: icono('folder-open', 'folder-open-outline') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Mi perfil', tabBarIcon: icono('person-circle', 'person-circle-outline') }} />
    </Tabs>
  )
}
