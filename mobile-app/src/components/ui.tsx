import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { ReactNode } from 'react'
import { color, radio, sombra } from '../lib/tema'

export function Tarjeta({ children, estilo }: { children: ReactNode; estilo?: ViewStyle }) {
  return <View style={[e.tarjeta, estilo]}>{children}</View>
}

export function Titulo({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return <View style={e.tituloFila}><Text style={e.titulo}>{children}</Text>{accion}</View>
}

type Tono = 'verde' | 'gris' | 'ambar' | 'rojo' | 'azul'
const tonos: Record<Tono, [string, string]> = {
  verde: ['#ECFDF5', '#047857'], gris: ['#F1F5F9', '#475569'], ambar: ['#FFFBEB', '#B45309'], rojo: ['#FEF2F2', '#B91C1C'], azul: ['#F0F9FF', '#0369A1'],
}
export function Insignia({ texto, tono = 'gris' }: { texto: string; tono?: Tono }) {
  const [bg, fg] = tonos[tono]
  return <View style={[e.insignia, { backgroundColor: bg }]}><Text style={[e.insigniaTxt, { color: fg }]}>{texto}</Text></View>
}
export const tonoValidacion = (s: string): Tono => (s === 'Validado' ? 'verde' : s === 'Rechazado' ? 'rojo' : 'ambar')
export const tonoContrato = (s: string): Tono => (s === 'Vigente' ? 'verde' : s === 'Por vencer' ? 'ambar' : s === 'Vencido' ? 'rojo' : 'gris')

export function Boton({ texto, onPress, tipo = 'primario', cargando, deshabilitado, icono }: {
  texto: string; onPress: () => void; tipo?: 'primario' | 'secundario' | 'peligro'; cargando?: boolean; deshabilitado?: boolean; icono?: keyof typeof Ionicons.glyphMap
}) {
  const estilos = { primario: [e.btn, e.btnPrim], secundario: [e.btn, e.btnSec], peligro: [e.btn, e.btnPel] }[tipo]
  const fg = tipo === 'secundario' ? color.textoSuave : '#fff'
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={cargando || deshabilitado}
      style={({ pressed }) => [...estilos, (pressed || deshabilitado) && { opacity: 0.7 }]}>
      {cargando ? <ActivityIndicator color={fg} /> : <>{icono && <Ionicons name={icono} size={18} color={fg} />}<Text style={[e.btnTxt, { color: fg }]}>{texto}</Text></>}
    </Pressable>
  )
}

export function Campo({ etiqueta, error, ...p }: TextInputProps & { etiqueta: string; error?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={e.etiqueta}>{etiqueta}</Text>
      <TextInput placeholderTextColor={color.textoTenue} style={[e.input, !!error && { borderColor: color.peligro }]} {...p} />
      {!!error && <Text style={e.error}>{error}</Text>}
    </View>
  )
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return <View style={e.centro}><ActivityIndicator size="large" color={color.primario} /><Text style={{ marginTop: 10, color: color.textoSuave }}>{texto}</Text></View>
}

export function Vacio({ icono = 'file-tray-outline', titulo, texto }: { icono?: keyof typeof Ionicons.glyphMap; titulo: string; texto?: string }) {
  return (
    <View style={e.centro}><Ionicons name={icono} size={44} color="#CBD5E1" />
      <Text style={{ marginTop: 8, fontWeight: '600', color: color.texto }}>{titulo}</Text>
      {!!texto && <Text style={{ marginTop: 4, color: color.textoSuave, textAlign: 'center' }}>{texto}</Text>}</View>
  )
}

export function Alerta({ texto, tipo = 'error', onReintentar }: { texto: string; tipo?: 'error' | 'aviso' | 'info'; onReintentar?: () => void }) {
  const p = { error: [color.peligroClaro, color.peligro], aviso: [color.avisoClaro, '#92400E'], info: [color.infoClaro, color.info] }[tipo]
  return (
    <View style={[e.alerta, { backgroundColor: p[0] }]}><Text style={{ color: p[1], flex: 1 }}>{texto}</Text>
      {onReintentar && <Pressable onPress={onReintentar}><Text style={{ color: p[1], fontWeight: '700' }}>Reintentar</Text></Pressable>}</View>
  )
}

export function Avatar({ nombre, tam = 48 }: { nombre: string; tam?: number }) {
  const ini = nombre.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('')
  return <View style={{ width: tam, height: tam, borderRadius: tam / 2, backgroundColor: '#D1FAE5', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: color.primarioOscuro, fontWeight: '700', fontSize: tam / 2.8 }}>{ini}</Text></View>
}

export function Dato({ t, v }: { t: string; v?: string | null }) {
  return <View style={{ marginBottom: 12 }}><Text style={e.datoT}>{t}</Text><Text style={e.datoV}>{v || '—'}</Text></View>
}

export function Kpi({ titulo, valor, icono, tono = color.primario }: { titulo: string; valor: number | string; icono: keyof typeof Ionicons.glyphMap; tono?: string }) {
  return (
    <View style={[e.kpi, sombra]}><View style={[e.kpiIcono, { backgroundColor: tono + '1A' }]}><Ionicons name={icono} size={20} color={tono} /></View>
      <Text style={e.kpiValor}>{valor}</Text><Text style={e.kpiTitulo} numberOfLines={2}>{titulo}</Text></View>
  )
}

export const e = StyleSheet.create({
  tarjeta: { backgroundColor: color.superficie, borderRadius: radio.md, borderWidth: 1, borderColor: color.borde, padding: 16, marginBottom: 14, ...sombra },
  tituloFila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  titulo: { fontSize: 16, fontWeight: '700', color: color.texto },
  insignia: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99 },
  insigniaTxt: { fontSize: 12, fontWeight: '600' },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, paddingHorizontal: 18, borderRadius: radio.sm, minHeight: 46 },
  btnPrim: { backgroundColor: color.primario }, btnSec: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#CBD5E1' }, btnPel: { backgroundColor: color.peligro },
  btnTxt: { fontWeight: '600', fontSize: 15 },
  etiqueta: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: radio.sm, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, color: color.texto, backgroundColor: '#fff' },
  error: { color: color.peligro, fontSize: 12, marginTop: 4 },
  centro: { alignItems: 'center', justifyContent: 'center', padding: 40 },
  alerta: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: radio.sm, marginBottom: 12 },
  datoT: { fontSize: 11, fontWeight: '700', color: color.textoTenue, textTransform: 'uppercase', letterSpacing: 0.5 },
  datoV: { fontSize: 15, color: color.texto, marginTop: 2 },
  kpi: { flex: 1, minWidth: '46%', backgroundColor: '#fff', borderRadius: radio.md, borderWidth: 1, borderColor: color.borde, padding: 14 },
  kpiIcono: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  kpiValor: { fontSize: 26, fontWeight: '700', color: color.texto }, kpiTitulo: { fontSize: 12, color: color.textoSuave },
})
