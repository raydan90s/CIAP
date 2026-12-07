import { guardar, leer } from './almacen.js'

// Conversaciones recientes (barra lateral). Solo en este navegador.
const CLAVE = 'tomo:conversaciones:v1'
const MAX = 20

export const leerConversaciones = () => leer(CLAVE, [])

export function guardarConversacion(id, mensajes) {
  const utiles = mensajes.filter((m) => m.rol === 'usuario' || m.estado === 'listo')
  if (!utiles.length) return leerConversaciones()
  const primera = utiles.find((m) => m.rol === 'usuario')
  const titulo = (primera?.texto || 'Conversación').replace(/\s+/g, ' ').slice(0, 60)
  const lista = leerConversaciones().filter((c) => c.id !== id)
  const nueva = [{ id, titulo, actualizada: Date.now(), mensajes: utiles }, ...lista].slice(0, MAX)
  guardar(CLAVE, nueva)
  return nueva
}

export function borrarConversaciones() {
  guardar(CLAVE, [])
  return []
}
