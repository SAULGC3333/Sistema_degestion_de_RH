import { Text, View } from 'react-native'
import { Avatar, Dato, Insignia, Tarjeta, Titulo } from './ui'
import { fecha, moneda } from '../lib/formato'
import { color } from '../lib/tema'
import type { EmpleadoDetalle } from '../lib/tipos'

/** Muestra la información del empleado; los datos sensibles (CURP/RFC/NSS) solo se pasan cuando el rol los puede ver. */
export function FichaEmpleado({ e }: { e: EmpleadoDetalle }) {
  return (
    <>
      <Tarjeta estilo={{ alignItems: 'center' }}>
        <Avatar nombre={e.nombreCompleto} tam={72} />
        <Text style={{ fontSize: 19, fontWeight: '700', color: color.texto, marginTop: 10, textAlign: 'center' }}>{e.nombreCompleto}</Text>
        <Text style={{ color: color.textoSuave, marginVertical: 4 }}>{e.puesto} · {e.departamento}</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}><Insignia texto={e.estado} tono={e.estado === 'Activo' ? 'verde' : 'gris'} />{e.esResponsableDeArea && <Insignia texto="Responsable de área" tono="azul" />}</View>
      </Tarjeta>
      <Tarjeta><Titulo>Información laboral</Titulo>
        <Dato t="Número de empleado" v={e.numeroEmpleado} /><Dato t="Departamento" v={e.departamento} /><Dato t="Puesto" v={e.puesto} />
        <Dato t="Tipo de contrato" v={e.tipoContratoEtiqueta} /><Dato t="Salario mensual" v={moneda(e.salario)} /><Dato t="Fecha de ingreso" v={fecha(e.fechaIngreso)} />
        {e.fechaBaja && <Dato t="Fecha de baja" v={fecha(e.fechaBaja)} />}</Tarjeta>
      <Tarjeta><Titulo>Datos de contacto</Titulo>
        <Dato t="Teléfono" v={e.telefono} /><Dato t="Correo electrónico" v={e.correo} /><Dato t="Domicilio" v={e.domicilio} /></Tarjeta>
      <Tarjeta><Titulo>Datos personales</Titulo>
        <Dato t="Fecha de nacimiento" v={fecha(e.fechaNacimiento)} /><Dato t="CURP" v={e.curp} /><Dato t="RFC" v={e.rfc} /><Dato t="NSS" v={e.nss} /></Tarjeta>
      <Tarjeta><Titulo>Contacto de emergencia</Titulo>
        <Dato t="Nombre" v={e.contactoEmergenciaNombre} /><Dato t="Teléfono" v={e.contactoEmergenciaTelefono} /><Dato t="Parentesco" v={e.contactoEmergenciaParentesco} /></Tarjeta>
    </>
  )
}
