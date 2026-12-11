import { useEffect, useState } from 'react'
import { FlatList, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import { Ionicons } from '@expo/vector-icons'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Titulo, Vacio, tonoContrato, tonoValidacion } from '../../components/ui'
import { VisorArchivo, type ArchivoLocal } from '../../components/VisorArchivo'
import { useApp } from '../../context/AppContext'
import { api, mensajeError } from '../../lib/api'
import { abrirConVisorExterno, compartir, descargarArchivo } from '../../lib/archivos'
import { fecha, fechaHora, tamano } from '../../lib/formato'
import { usarCarga } from '../../lib/usarCarga'
import { color, radio } from '../../lib/tema'
import type { Contrato, EmpleadoLista, Expediente, Opcion, Pagina } from '../../lib/tipos'

const TIPOS_SUBIDA: Opcion[] = [
  { valor: 'IdentificacionOficial', etiqueta: 'Identificación oficial' }, { valor: 'Curp', etiqueta: 'CURP' }, { valor: 'Rfc', etiqueta: 'RFC' },
  { valor: 'NumeroSeguroSocial', etiqueta: 'Número de Seguro Social' }, { valor: 'ComprobanteDomicilio', etiqueta: 'Comprobante de domicilio' },
  { valor: 'ActaNacimiento', etiqueta: 'Acta de nacimiento' }, { valor: 'ComprobanteEstudios', etiqueta: 'Comprobante de estudios' }, { valor: 'Adicional', etiqueta: 'Documento adicional' },
]

function Buscador({ onElegir }: { onElegir: (e: EmpleadoLista) => void }) {
  const [texto, setTexto] = useState('')
  const [lista, setLista] = useState<EmpleadoLista[]>([])
  const [buscando, setBuscando] = useState(false)
  useEffect(() => {
    const t = setTimeout(async () => {
      setBuscando(true)
      try { setLista((await api.get<Pagina<EmpleadoLista>>('/api/empleados', { params: { busqueda: texto || undefined, tamano: 15 } })).data.elementos) } catch { setLista([]) }
      setBuscando(false)
    }, 300)
    return () => clearTimeout(t)
  }, [texto])
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: color.borde }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', borderRadius: radio.sm, paddingHorizontal: 10 }}>
          <Ionicons name="search" size={18} color={color.textoTenue} />
          <TextInput value={texto} onChangeText={setTexto} placeholder="Buscar empleado para ver su expediente" placeholderTextColor={color.textoTenue} style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 8, color: color.texto }} />
        </View>
      </View>
      <FlatList data={lista} keyExtractor={x => String(x.id)} contentContainerStyle={{ padding: 12 }} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={buscando ? <Cargando texto="Buscando…" /> : <Vacio icono="folder-open-outline" titulo="Seleccione un empleado" texto="Busque por nombre o número de empleado." />}
        renderItem={({ item }) => (
          <Pressable onPress={() => onElegir(item)} style={{ backgroundColor: '#fff', padding: 12, borderRadius: radio.md, borderWidth: 1, borderColor: color.borde, marginBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: color.texto }}>{item.nombreCompleto}</Text>
            <Text style={{ color: color.textoSuave, fontSize: 12 }}>{item.numeroEmpleado} · {item.departamento}</Text></Pressable>)} />
    </View>
  )
}

function Detalle({ empleadoId, nombre, onCambiar }: { empleadoId: number; nombre?: string; onCambiar?: () => void }) {
  const { puede } = useApp()
  const gestionar = puede('expedientes.gestionar')
  const gestionarContratos = puede('contratos.gestionar')
  const [pestana, setPestana] = useState<'docs' | 'contratos'>('docs')
  const [visor, setVisor] = useState<ArchivoLocal | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [tipo, setTipo] = useState(TIPOS_SUBIDA[0].valor)
  const [mostrarSubida, setMostrarSubida] = useState(false)
  const [msg, setMsg] = useState<{ t: 'error' | 'info'; m: string } | null>(null)

  const exp = usarCarga(() => api.get<Expediente>(`/api/empleados/${empleadoId}/expediente`).then(r => r.data), [empleadoId])
  const con = usarCarga(() => api.get<Contrato[]>('/api/contratos', { params: { empleadoId } }).then(r => r.data), [empleadoId])

  const abrir = async (ruta: string, nombreArchivo: string, clave: string, modo: 'ver' | 'compartir') => {
    setOcupado(clave); setMsg(null)
    try {
      const { uri, tipo: t } = await descargarArchivo(ruta, nombreArchivo)
      if (modo === 'compartir') await compartir(uri, t)
      else if (t.startsWith('image/') || Platform.OS === 'ios') setVisor({ uri, tipo: t, nombre: nombreArchivo })
      else await abrirConVisorExterno(uri, t)
    } catch (e) { setMsg({ t: 'error', m: mensajeError(e) }) } finally { setOcupado(null) }
  }

  const subir = async () => {
    setMsg(null)
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/png', 'image/jpeg'], copyToCacheDirectory: true })
    if (r.canceled) return
    const a = r.assets[0]
    if ((a.size ?? 0) > 10 * 1024 * 1024) return setMsg({ t: 'error', m: 'El archivo excede 10 MB.' })
    setOcupado('subir')
    try {
      const fd = new FormData()
      fd.append('archivo', { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' } as unknown as Blob)
      fd.append('tipo', tipo); fd.append('visibleParaEmpleado', 'true')
      await api.post(`/api/empleados/${empleadoId}/documentos`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 })
      setMsg({ t: 'info', m: 'Documento cargado correctamente.' }); setMostrarSubida(false); void exp.recargar()
    } catch (e) { setMsg({ t: 'error', m: mensajeError(e) }) } finally { setOcupado(null) }
  }

  const generarPdf = async (c: Contrato) => {
    setOcupado(`g${c.id}`); setMsg(null)
    try { await api.post(`/api/contratos/${c.id}/generar-pdf`); setMsg({ t: 'info', m: `PDF del contrato ${c.folio} generado.` }); void con.recargar(); void exp.recargar() }
    catch (e) { setMsg({ t: 'error', m: mensajeError(e) }) } finally { setOcupado(null) }
  }

  if (exp.cargando) return <Cargando />
  if (exp.error || !exp.datos) return <View style={{ padding: 16 }}><Alerta texto={exp.error ?? 'Sin datos'} onReintentar={exp.reintentar} /></View>
  const e = exp.datos

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={exp.refrescando} onRefresh={() => { void exp.recargar(); void con.recargar() }} tintColor={color.primario} />}>
      {onCambiar && <Pressable onPress={onCambiar} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10 }}><Ionicons name="chevron-back" size={18} color={color.primarioOscuro} /><Text style={{ color: color.primarioOscuro, fontWeight: '600' }}>Cambiar empleado</Text></Pressable>}
      <Text style={{ fontSize: 18, fontWeight: '800', color: color.texto, marginBottom: 10 }}>{nombre ?? e.nombreEmpleado}</Text>
      {e.documentosFaltantes.length > 0 && <Alerta tipo="aviso" texto={`Documentación pendiente: ${e.documentosFaltantes.join(', ')}.`} />}
      {msg && <Alerta tipo={msg.t} texto={msg.m} />}

      <View style={{ flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: radio.sm, padding: 3, marginBottom: 14 }}>
        {(['docs', 'contratos'] as const).map(p => (
          <Pressable key={p} onPress={() => setPestana(p)} style={{ flex: 1, paddingVertical: 9, borderRadius: 6, backgroundColor: pestana === p ? '#fff' : 'transparent', alignItems: 'center' }}>
            <Text style={{ fontWeight: '600', color: pestana === p ? color.primarioOscuro : color.textoSuave }}>{p === 'docs' ? `Documentos (${e.documentos.length})` : `Contratos (${con.datos?.length ?? 0})`}</Text></Pressable>))}
      </View>

      {pestana === 'docs' ? (
        <>
          {gestionar && (
            <Tarjeta>
              {!mostrarSubida ? <Boton icono="cloud-upload-outline" texto="Subir documento" onPress={() => setMostrarSubida(true)} /> : (
                <>
                  <Titulo>Subir documento</Titulo>
                  <Text style={{ color: color.textoSuave, marginBottom: 8 }}>Tipo de documento</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                    {TIPOS_SUBIDA.map(t => <Pressable key={t.valor} onPress={() => setTipo(t.valor)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: tipo === t.valor ? color.primario : '#F1F5F9' }}><Text style={{ color: tipo === t.valor ? '#fff' : color.textoSuave, fontSize: 13, fontWeight: '600' }}>{t.etiqueta}</Text></Pressable>)}
                  </View>
                  <View style={{ gap: 8 }}><Boton icono="attach" texto="Elegir archivo y cargar" onPress={subir} cargando={ocupado === 'subir'} /><Boton tipo="secundario" texto="Cancelar" onPress={() => setMostrarSubida(false)} /></View>
                  <Text style={{ color: color.textoTenue, fontSize: 12, marginTop: 8 }}>PDF, PNG o JPG. Máximo 10 MB.</Text>
                </>)}
            </Tarjeta>)}
          {e.documentos.length === 0 ? <Vacio titulo="Sin documentos" texto="Aún no hay documentos autorizados en este expediente." /> : e.documentos.map(d => (
            <Tarjeta key={d.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: color.texto }}>{d.tipoEtiqueta}</Text><Text style={{ color: color.textoSuave, fontSize: 13 }} numberOfLines={1}>{d.nombreArchivo}</Text>
                  <Text style={{ color: color.textoTenue, fontSize: 12 }}>{tamano(d.tamanoBytes)} · {fechaHora(d.fechaCarga)}</Text></View>
                <Insignia texto={d.estadoEtiqueta} tono={tonoValidacion(d.estado)} /></View>
              {!!d.observaciones && <Text style={{ color: color.textoSuave, fontSize: 12, marginTop: 6 }}>{d.observaciones}</Text>}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <View style={{ flex: 1 }}><Boton tipo="secundario" icono="eye-outline" texto="Ver" onPress={() => abrir(`/api/documentos/${d.id}/descargar`, d.nombreArchivo, `v${d.id}`, 'ver')} cargando={ocupado === `v${d.id}`} /></View>
                <View style={{ flex: 1 }}><Boton tipo="secundario" icono="download-outline" texto="Descargar" onPress={() => abrir(`/api/documentos/${d.id}/descargar`, d.nombreArchivo, `d${d.id}`, 'compartir')} cargando={ocupado === `d${d.id}`} /></View></View>
            </Tarjeta>))}
        </>
      ) : con.cargando ? <Cargando /> : !con.datos?.length ? <Vacio titulo="Sin contratos" texto="No hay contratos registrados." /> : con.datos.map(c => (
        <Tarjeta key={c.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: color.texto }}>{c.folio}</Text><Text style={{ color: color.textoSuave, fontSize: 13 }}>{c.tipoEtiqueta}</Text>
              <Text style={{ color: color.textoTenue, fontSize: 12 }}>{fecha(c.fechaInicio)} – {c.fechaVencimiento ? fecha(c.fechaVencimiento) : 'Indefinido'}</Text></View>
            <Insignia texto={c.estado} tono={tonoContrato(c.estado)} /></View>
          <View style={{ gap: 8, marginTop: 12 }}>
            {c.tienePdf && <Boton tipo="secundario" icono="download-outline" texto="Descargar contrato PDF" onPress={() => abrir(`/api/contratos/${c.id}/descargar`, `Contrato_${c.folio}.pdf`, `c${c.id}`, Platform.OS === 'ios' ? 'ver' : 'ver')} cargando={ocupado === `c${c.id}`} />}
            {gestionarContratos && !c.cancelado && <Boton icono="document-text-outline" texto={c.tienePdf ? 'Regenerar PDF' : 'Generar PDF'} onPress={() => generarPdf(c)} cargando={ocupado === `g${c.id}`} />}
          </View>
        </Tarjeta>))}
      <VisorArchivo archivo={visor} onCerrar={() => setVisor(null)} />
    </ScrollView>
  )
}

export default function Expedientes() {
  const { sesion, esPersonalRh, puede } = useApp()
  const params = useLocalSearchParams<{ empleado?: string }>()
  const router = useRouter()
  const [elegido, setElegido] = useState<{ id: number; nombre: string } | null>(null)
  useEffect(() => { if (params.empleado) setElegido({ id: Number(params.empleado), nombre: '' }) }, [params.empleado])

  if (!esPersonalRh || !puede('expedientes.ver')) {
    return sesion?.empleadoId ? <Detalle empleadoId={sesion.empleadoId} /> : <Vacio titulo="Sin expediente" texto="Su usuario no está vinculado a un empleado." />
  }
  if (!elegido) return <Buscador onElegir={e => setElegido({ id: e.id, nombre: e.nombreCompleto })} />
  return <Detalle key={elegido.id} empleadoId={elegido.id} nombre={elegido.nombre || undefined} onCambiar={() => { setElegido(null); router.setParams({ empleado: undefined }) }} />
}
