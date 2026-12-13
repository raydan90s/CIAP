import { guardar, leer } from './almacen.js'
import { respuestaDemo } from './demo.js'

const API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')

/** Sin VITE_API_URL la página funciona con respuestas de ejemplo (modo demo). */
export const modoDemo = !API_URL

// Id al azar de este navegador, sin datos personales: si alguien juega con Tomo, la pausa es solo
// para ese navegador y no para todos los que comparten la red del campus.
let cliente = null
function idCliente() {
  if (!cliente) {
    cliente = leer('tomo:cliente', null) || crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`
    guardar('tomo:cliente', cliente)
  }
  return cliente
}

async function post(ruta, datos, ms = 35000) {
  const control = new AbortController()
  const reloj = setTimeout(() => control.abort(), ms)
  try {
    const r = await fetch(`${API_URL}${ruta}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
      signal: control.signal,
    })
    const cuerpo = await r.json().catch(() => ({}))
    if (r.status === 429) throw new Error(cuerpo.error || 'Hay muchas consultas en este momento. Espera unos segundos e intenta de nuevo.')
    if (!r.ok) throw new Error(cuerpo.error || `Error del servidor (${r.status})`)
    return cuerpo
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('La respuesta tardó demasiado. Intenta de nuevo.')
    if (e instanceof TypeError) throw new Error('No se pudo conectar con el servidor.')
    throw e
  } finally {
    clearTimeout(reloj)
  }
}

/** Con { voz: true } (en una llamada) la respuesta es corta y trae "audio" (mp3 en base64). */
export function preguntar(pregunta, sessionId, perfil, { voz = false, anterior } = {}) {
  if (modoDemo) return respuestaDemo(pregunta, sessionId)
  const datos = { pregunta, sessionId, cliente: idCliente(), perfil, ...(anterior && { anterior }) }
  return post('/preguntar', voz ? { ...datos, voz } : datos)
}

/** Frase fija dicha con la voz de Tomo (Amazon Polly). Sin servidor, el navegador la lee. */
export async function hablar(texto) {
  if (modoDemo) return { audio: null }
  return post('/voz', { texto }, 10000)
}

export async function enviarOpinion(datos) {
  if (modoDemo) return { ok: true, guardado: false }
  return post('/feedback', datos, 10000)
}

/** Sugiere un documento para la Biblioteca. Queda pendiente hasta que el equipo lo apruebe. */
export async function sugerirDocumento(datos) {
  if (modoDemo) {
    await new Promise((r) => setTimeout(r, 600))
    return { ok: true, id: 'demo' }
  }
  return post('/sugerir', datos, 30000)
}
