import { guardar, leer } from './almacen.js'

// Conversaciones recientes (barra lateral). Solo en este navegador.
const CLAVE = 'tomo:conversaciones:v1'
const MAX = 20 // sin contar las fijadas, que nunca se descartan

export const leerConversaciones = () => leer(CLAVE, [])

/** Fijadas primero; dentro de cada grupo, la más reciente arriba. Recorta las no fijadas a MAX. */
function ordenar(lista) {
  const porFecha = (a, b) => b.actualizada - a.actualizada
  const fijadas = lista.filter((c) => c.fijada).sort(porFecha)
  const resto = lista.filter((c) => !c.fijada).sort(porFecha).slice(0, MAX)
  return [...fijadas, ...resto]
}

function escribir(lista) {
  const ordenada = ordenar(lista)
  guardar(CLAVE, ordenada)
  return ordenada
}

export function guardarConversacion(id, mensajes) {
  const utiles = mensajes.filter((m) => m.rol === 'usuario' || m.estado === 'listo')
  if (!utiles.length) return leerConversaciones()
  const lista = leerConversaciones()
  const previa = lista.find((c) => c.id === id)
  const primera = utiles.find((m) => m.rol === 'usuario')
  // Si el usuario la renombró, se respeta su título.
  const titulo = previa?.renombrada ? previa.titulo : (primera?.texto || 'Conversación').replace(/\s+/g, ' ').slice(0, 60)
  return escribir([{ ...previa, id, titulo, actualizada: Date.now(), mensajes: utiles }, ...lista.filter((c) => c.id !== id)])
}

export function renombrarConversacion(id, titulo) {
  const limpio = titulo.replace(/\s+/g, ' ').trim().slice(0, 60)
  if (!limpio) return leerConversaciones()
  return escribir(leerConversaciones().map((c) => (c.id === id ? { ...c, titulo: limpio, renombrada: true } : c)))
}

export function fijarConversacion(id, fijada) {
  return escribir(leerConversaciones().map((c) => (c.id === id ? { ...c, fijada } : c)))
}

export function borrarConversacion(id) {
  return escribir(leerConversaciones().filter((c) => c.id !== id))
}

/** La conversación como texto plano, para copiar o descargar. */
export function conversacionComoTexto(c) {
  const lineas = [c.titulo, '']
  for (const m of c.mensajes) {
    if (m.rol === 'usuario') lineas.push(`Tú: ${m.texto}`, '')
    else {
      lineas.push(`Tomo: ${m.respuesta || ''}`)
      for (const f of m.citas || []) lineas.push(`  [${f.id}] ${f.titulo || 'Reglamento'}${f.articulo ? `, art. ${f.articulo}` : ''}${f.pagina ? `, pág. ${f.pagina}` : ''}`)
      lineas.push('')
    }
  }
  return lineas.join('\n').trim()
}

export function borrarConversaciones() {
  guardar(CLAVE, [])
  return []
}
