import { ActivityIndicator, View } from 'react-native'
import { color } from '../lib/tema'

// Pantalla puente: el guardián del layout redirige según el estado de configuración y sesión.
export default function Index() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={color.primario} /></View>
}
