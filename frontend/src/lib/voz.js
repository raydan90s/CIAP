// Voz con lo que ya trae el navegador (sin costo y sin servidor):
//   dictado → Web Speech API (Chrome, Edge, Safari)
//   lectura → speechSynthesis (todos los navegadores modernos)

const Reconocimiento = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

export const puedeDictar = Boolean(Reconocimiento)
export const puedeLeer = typeof window !== 'undefined' && 'speechSynthesis' in window

/** Empieza a dictar. Devuelve una función para detener. */
export function dictar({ alTexto, alTerminar, alError }) {
  if (!Reconocimiento) return () => {}
  const r = new Reconocimiento()
  r.lang = 'es-EC'
  r.interimResults = true
  r.continuous = false
  r.onresult = (e) => alTexto(Array.from(e.results, (x) => x[0].transcript).join(''))
  r.onerror = (e) => alError?.(e.error)
  r.onend = () => alTerminar?.()
  r.start()
  return () => r.stop()
}

function vozEnEspanol() {
  const voces = window.speechSynthesis.getVoices()
  return voces.find((v) => /^es-(EC|419|MX|US|CO)/i.test(v.lang)) || voces.find((v) => /^es/i.test(v.lang))
}

export function leerEnVozAlta(texto, alTerminar) {
  if (!puedeLeer) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(texto)
  u.lang = 'es-EC'
  const voz = vozEnEspanol()
  if (voz) u.voice = voz
  u.rate = 1.02
  u.onend = () => alTerminar?.()
  window.speechSynthesis.speak(u)
}

export function callar() {
  if (puedeLeer) window.speechSynthesis.cancel()
}
