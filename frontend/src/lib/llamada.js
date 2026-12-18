// "Llamar a Tomo": conversación por voz, por turnos.
//   oído  → Web Speech API del navegador (es-EC): termina el turno sola al detectar silencio.
//   voz   → Amazon Polly (mp3 que devuelve la Lambda); si no llega, la voz del navegador.
//   nivel → Web Audio: el anillo alrededor de Tomo late con tu voz y con la suya.
import { hablar } from './api.js'
import { callar, leerEnVozAlta, puedeLeer } from './voz.js'

const Reconocimiento = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

export const puedeLlamar =
  Boolean(Reconocimiento) && typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)

export const FRASES = {
  saludo: '¡Hola! Soy Tomo, ¡qué gusto saludarte! ¿En qué te puedo ayudar hoy con los reglamentos de Espol?',
  relleno: ['Déjame revisar el reglamento.', 'Un momento, lo busco.', 'Dame un segundo, reviso los artículos.'],
  sigues: '¿Sigues ahí? Puedes preguntarme por becas, admisión, disciplina o grado.',
  adios: 'Voy a colgar. ¡Éxitos en el semestre!',
  error: 'Perdón, no pude consultar los reglamentos. ¿Me lo repites?',
  sinVoz: 'Perdón, tu navegador no me deja entender lo que dices. Prueba con Chrome o Edge, o escríbeme tu pregunta.',
}

// Palabras de charla: si TODO lo dicho son estas, Tomo no va a buscar en el reglamento y no
// tiene sentido decir "déjame revisar el reglamento". "sí" no está: pide ampliar y sí busca.
const PALABRAS_CHARLA = new Set(
  (
    'hola holi buenas buenos dias tardes noches hey que tal saludos tomo como estas estás gracias muchas mil ' +
    'chao chau adios hasta luego pronto nos vemos bye no ok okay listo perfecto entendido entiendo vale ' +
    'bueno de acuerdo ya tranquilo te preocupes pasa nada mas por ahora asi estoy esta bien eso es todo ' +
    'seria me quedo claro excelente genial amable expliques necesito hace falta podemos dejarlo terminar ' +
    'cortar aqui ahi la conversacion llamada cuelga colgar puedes la tu ayuda informacion ' +
    'llamas nombre cual vas va quien eres verdad realidad todo sabes hablar sobre temas oye mira'
  ).split(' '),
)
const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')

/** "Hola", "no, gracias", "ya podemos dejarlo aquí": solo charla, no una pregunta. */
export function esCharla(texto) {
  const palabras = sinTildes(texto.toLowerCase()).replace(/[^a-zñ ]/g, ' ').split(/\s+/).filter(Boolean)
  return palabras.length > 0 && palabras.length <= 14 && palabras.every((p) => PALABRAS_CHARLA.has(p))
}

// Las frases fijas se piden una sola vez por visita.
const cache = new Map()
export function audioDeFrase(texto) {
  if (!cache.has(texto)) {
    cache.set(
      texto,
      hablar(texto)
        .then((r) => r.audio || null)
        .catch(() => {
          cache.delete(texto)
          return null
        }),
    )
  }
  return cache.get(texto)
}

// Errores que no dejan hablar con Tomo. "service-not-allowed" no es del micrófono (ese permiso ya se
// dio): es el navegador negando su servicio de voz, como Brave u Opera.
const SIN_MICROFONO = ['not-allowed', 'audio-capture']
const SIN_VOZ = ['network', 'service-not-allowed', 'language-not-supported', 'bad-grammar']
// Si el reconocimiento no da ni un resultado ni termina en este tiempo, se quedó colgado.
// (Con silencio, Chrome termina solo a los ~8 s.)
export const MS_SIN_RESPUESTA = 15000

/** Error de escuchar(): tipo "microfono" (sin permiso) o "voz" (el navegador no reconoce). */
export class ErrorDeEscucha extends Error {
  constructor(tipo, codigo) {
    super(codigo)
    this.tipo = tipo
    this.codigo = codigo
  }
}

/**
 * Escucha un turno. La promesa da el texto dicho, '' si hubo silencio o null si se canceló;
 * falla con ErrorDeEscucha si no hay micrófono o si el navegador no puede reconocer la voz.
 */
export function escuchar({ alParcial }) {
  let r
  let listo = false
  let resolver
  let reloj = null
  const promesa = new Promise((resolve, reject) => {
    const fallar = (tipo, codigo) => {
      if (listo) return
      listo = true
      clearTimeout(reloj)
      reject(new ErrorDeEscucha(tipo, codigo))
      try {
        r.abort()
      } catch {
        /* ya terminó */
      }
    }
    const vigilar = () => {
      clearTimeout(reloj)
      reloj = setTimeout(() => fallar('voz', 'sin-respuesta'), MS_SIN_RESPUESTA)
    }
    resolver = (v) => {
      if (listo) return
      listo = true
      clearTimeout(reloj)
      resolve(v)
    }
    r = new Reconocimiento()
    r.lang = 'es-EC'
    r.interimResults = true
    r.continuous = false
    let final = ''
    let parcial = ''
    r.onresult = (e) => {
      vigilar()
      final = ''
      parcial = ''
      for (const x of e.results) {
        if (x.isFinal) final += x[0].transcript
        else parcial += x[0].transcript
      }
      alParcial?.(`${final}${parcial}`.trim())
    }
    r.onerror = (e) => {
      if (SIN_MICROFONO.includes(e.error)) fallar('microfono', e.error)
      else if (SIN_VOZ.includes(e.error)) fallar('voz', e.error)
      // "no-speech" y "aborted": silencio o cancelación, onend lo resuelve.
    }
    r.onend = () => resolver(`${final || parcial}`.trim())
    try {
      r.start()
      vigilar()
    } catch {
      resolver('')
    }
  })
  return {
    promesa,
    cancelar: () => {
      resolver(null)
      try {
        r.abort()
      } catch {
        /* ya terminó */
      }
    },
  }
}

/** Reproduce el mp3 (o lee el texto con la voz del navegador). La promesa se cumple al terminar. */
export function reproducir(audio, texto, { ctx, analizador } = {}) {
  let detener = () => {}
  const promesa = new Promise((resolve) => {
    if (audio) {
      const el = new Audio(`data:audio/mpeg;base64,${audio}`)
      let fuente = null
      if (ctx && analizador) {
        try {
          fuente = ctx.createMediaElementSource(el)
          fuente.connect(analizador)
        } catch {
          fuente = null
        }
      }
      let hecho = false
      const fin = () => {
        if (hecho) return
        hecho = true
        fuente?.disconnect()
        resolve()
      }
      el.onended = fin
      el.onerror = fin
      detener = () => {
        el.pause()
        fin()
      }
      el.play().catch(fin)
    } else if (texto && puedeLeer) {
      leerEnVozAlta(texto, resolve)
      detener = () => {
        callar()
        resolve()
      }
    } else {
      resolve()
    }
  })
  return { promesa, detener: () => detener() }
}

/** Volumen de 0 a 1 de un analizador de Web Audio. */
export function nivelDe(analizador, buffer) {
  if (!analizador) return 0
  analizador.getByteTimeDomainData(buffer)
  let suma = 0
  for (let i = 0; i < buffer.length; i++) {
    const v = (buffer[i] - 128) / 128
    suma += v * v
  }
  return Math.min(1, Math.sqrt(suma / buffer.length) * 4)
}

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
