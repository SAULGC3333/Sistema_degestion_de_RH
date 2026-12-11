import { Image, Modal, Pressable, Text, View } from 'react-native'
import { WebView } from 'react-native-webview'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { compartir } from '../lib/archivos'
import { color } from '../lib/tema'

export interface ArchivoLocal { uri: string; tipo: string; nombre: string }

/** Visor dentro de la app: imágenes con <Image> y PDF con WebView (iOS). En Android el PDF se abre con el visor del sistema. */
export function VisorArchivo({ archivo, onCerrar }: { archivo: ArchivoLocal | null; onCerrar: () => void }) {
  return (
    <Modal visible={!!archivo} animationType="slide" onRequestClose={onCerrar}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: color.borde, gap: 12 }}>
          <Pressable onPress={onCerrar} accessibilityLabel="Cerrar visor" hitSlop={10}><Ionicons name="close" size={26} color={color.texto} /></Pressable>
          <Text style={{ flex: 1, fontWeight: '600', color: color.texto }} numberOfLines={1}>{archivo?.nombre}</Text>
          {archivo && <Pressable onPress={() => compartir(archivo.uri, archivo.tipo).catch(() => undefined)} accessibilityLabel="Compartir" hitSlop={10}><Ionicons name="share-outline" size={24} color={color.primarioOscuro} /></Pressable>}
        </View>
        {archivo?.tipo.startsWith('image/')
          ? <Image source={{ uri: archivo.uri }} resizeMode="contain" style={{ flex: 1 }} />
          : archivo && <WebView source={{ uri: archivo.uri }} originWhitelist={['*']} allowFileAccess allowingReadAccessToURL={archivo.uri} style={{ flex: 1 }} />}
      </SafeAreaView>
    </Modal>
  )
}
