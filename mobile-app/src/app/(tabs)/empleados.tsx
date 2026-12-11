import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Alerta, Avatar, Cargando, Insignia, Vacio } from '../../components/ui'
import { FichaEmpleado } from '../../components/FichaEmpleado'
import { useApp } from '../../context/AppContext'
import { api, mensajeError } from '../../lib/api'
import { usarCarga } from '../../lib/usarCarga'
import { color, radio } from '../../lib/tema'
import type { Departamento, EmpleadoDetalle, EmpleadoLista, Pagina } from '../../lib/tipos'

const TAM = 20

function ListaEmpleados() {
  const router = useRouter()
  const [busqueda, setBusqueda] = useState('')
  const [q, setQ] = useState('')
  const [depto, setDepto] = useState<number | null>(null)
  const [items, setItems] = useState<EmpleadoLista[]>([])
  const [total, setTotal] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [cargando, setCargando] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const solicitud = useRef(0)
  const { datos: deptos } = usarCarga(() => api.get<Departamento[]>('/api/departamentos', { params: { soloActivos: true } }).then(r => r.data), [])

  useEffect(() => { const t = setTimeout(() => setQ(busqueda), 350); return () => clearTimeout(t) }, [busqueda])

  const cargar = useCallback(async (p: number, reemplazar: boolean) => {
    const id = ++solicitud.current
    setCargando(true); setError(null)
    try {
      const r = (await api.get<Pagina<EmpleadoLista>>('/api/empleados', { params: { busqueda: q || undefined, departamentoId: depto ?? undefined, pagina: p, tamano: TAM } })).data
      if (id !== solicitud.current) return
      setItems(prev => (reemplazar ? r.elementos : [...prev, ...r.elementos])); setTotal(r.total); setPagina(p)
    } catch (e) { if (id === solicitud.current) setError(mensajeError(e)) }
    finally { if (id === solicitud.current) { setCargando(false); setRefrescando(false) } }
  }, [q, depto])

  useEffect(() => { void cargar(1, true) }, [cargar])

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: color.borde }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', borderRadius: radio.sm, paddingHorizontal: 10 }}>
          <Ionicons name="search" size={18} color={color.textoTenue} />
          <TextInput value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por nombre o número" placeholderTextColor={color.textoTenue}
            style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 8, fontSize: 15, color: color.texto }} autoCorrect={false} />
          {!!busqueda && <Pressable onPress={() => setBusqueda('')}><Ionicons name="close-circle" size={18} color={color.textoTenue} /></Pressable>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ gap: 8 }}>
          {[{ id: null, nombre: 'Todos' }, ...(deptos ?? [])].map(d => (
            <Pressable key={String(d.id)} onPress={() => setDepto(d.id)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, backgroundColor: depto === d.id ? color.primario : '#F1F5F9' }}>
              <Text style={{ color: depto === d.id ? '#fff' : color.textoSuave, fontWeight: '600', fontSize: 13 }}>{d.nombre}</Text></Pressable>))}
        </ScrollView>
      </View>
      {error && <View style={{ padding: 12 }}><Alerta texto={error} onReintentar={() => cargar(1, true)} /></View>}
      <FlatList data={items} keyExtractor={x => String(x.id)} contentContainerStyle={{ padding: 12 }}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); void cargar(1, true) }} tintColor={color.primario} />}
        onEndReachedThreshold={0.4} onEndReached={() => { if (!cargando && items.length < total) void cargar(pagina + 1, false) }}
        ListHeaderComponent={<Text style={{ color: color.textoSuave, marginBottom: 8 }}>{total} empleado(s)</Text>}
        ListEmptyComponent={cargando ? <Cargando /> : <Vacio icono="people-outline" titulo="Sin resultados" texto="Pruebe con otra búsqueda o departamento." />}
        ListFooterComponent={cargando && items.length > 0 ? <ActivityIndicator style={{ margin: 16 }} color={color.primario} /> : undefined}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/empleado/${item.id}`)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: 12, borderRadius: radio.md, borderWidth: 1, borderColor: color.borde, marginBottom: 10 }, pressed && { opacity: 0.7 }]}>
            <Avatar nombre={item.nombreCompleto} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: color.texto }} numberOfLines={1}>{item.nombreCompleto}</Text>
              <Text style={{ color: color.textoSuave, fontSize: 13 }} numberOfLines={1}>{item.puesto}</Text>
              <Text style={{ color: color.textoTenue, fontSize: 12 }}>{item.numeroEmpleado} · {item.departamento}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}><Insignia texto={item.estado} tono={item.estado === 'Activo' ? 'verde' : 'gris'} /><Ionicons name="chevron-forward" size={16} color={color.textoTenue} /></View>
          </Pressable>)} />
    </View>
  )
}

function MiFicha() {
  const { datos, cargando, error, reintentar, recargar, refrescando } = usarCarga(() => api.get<EmpleadoDetalle>('/api/empleados/mi-perfil').then(r => r.data), [])
  if (cargando) return <Cargando />
  if (error || !datos) return <View style={{ padding: 16 }}><Alerta texto={error ?? 'Sin datos'} onReintentar={reintentar} /></View>
  return <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={refrescando} onRefresh={recargar} />}><FichaEmpleado e={datos} /></ScrollView>
}

export default function Empleados() {
  const { esPersonalRh } = useApp()
  return esPersonalRh ? <ListaEmpleados /> : <MiFicha />
}
