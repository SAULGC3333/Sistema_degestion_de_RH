import * as FileSystem from 'expo-file-system/legacy'
import * as Sharing from 'expo-sharing'
import * as IntentLauncher from 'expo-intent-launcher'
import { Platform } from 'react-native'
import { obtenerServidor, obtenerToken } from './api'

/** Descarga un archivo protegido (con el token JWT) a la caché de la aplicación. */
export async function descargarArchivo(ruta: string, nombre: string): Promise<{ uri: string; tipo: string }> {
  const seguro = nombre.replace(/[^\w.\-]+/g, '_')
  const destino = `${FileSystem.cacheDirectory}${Date.now()}_${seguro}`
  const r = await FileSystem.downloadAsync(`${obtenerServidor()}${ruta}`, destino, { headers: { Authorization: `Bearer ${obtenerToken()}` } })
  if (r.status !== 200) {
    await FileSystem.deleteAsync(destino, { idempotent: true })
    throw new Error(r.status === 403 ? 'No tiene autorización para acceder a este archivo.' : `No se pudo descargar el archivo (error ${r.status}).`)
  }
  const tipo = nombre.toLowerCase().endsWith('.pdf') ? 'application/pdf' : nombre.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'
  return { uri: r.uri, tipo }
}

/** Abre el archivo con el visor del sistema (Android) o la hoja de compartir/vista previa (iOS). */
export async function abrirConVisorExterno(uri: string, tipo: string) {
  if (Platform.OS === 'android') {
    const contenido = await FileSystem.getContentUriAsync(uri)
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: contenido, flags: 1, type: tipo })
    return
  }
  await compartir(uri, tipo)
}

export async function compartir(uri: string, tipo: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este dispositivo no permite compartir archivos.')
  await Sharing.shareAsync(uri, { mimeType: tipo, dialogTitle: 'Guardar o compartir documento' })
}
