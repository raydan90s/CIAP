import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion'
import { ArrowUpRight, Hand, Mic, MicOff, PhoneOff } from 'lucide-react'
import { FRASES, audioDeFrase, esCharla, escuchar, esperar, nivelDe, reproducir } from '../lib/llamada.js'
import { nombreCorto } from '../lib/reglamentos.js'
import { paginas } from '../lib/formato.js'
import Tomo from './Tomo.jsx'

const ROTULOS = {
  conectando: 'Conectando…',
  escuchando: 'Te escucho',
  pensando: 'Buscando en los reglamentos…',
  hablando: 'Tomo está hablando',
  silenciado: 'Micrófono silenciado',
  pausa: 'Tomo está en pausa',
  'sin-permiso': 'Sin acceso al micrófono',
  'sin-voz': 'No te puedo entender',
}

// Micrófono con voz: nivel (0–1) y cuántas muestras de 100 ms por encima hacen "habló ~1 s".
const NIVEL_DE_VOZ = 0.2
const MUESTRAS_DE_VOZ = 10

const al = (lista) => lista[Math.floor(Math.random() * lista.length)]
const reloj = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

function etiquetaCita(c) {
  const articulo = !c.articulo ? c.titulo : /^\d/.test(c.articulo) ? `Artículo ${c.articulo}` : c.articulo
  return `${articulo} · ${nombreCorto(c.documento, c.titulo)} · ${paginas(c)}`
}

/**
 * Llamada por voz con Tomo, por turnos: saluda → escucha → busca (con una frase de relleno si
 * tarda) → responde en voz alta. Lo distinto: mientras habla, la fuente que está citando se abre
 * en el panel de la derecha, en la página exacta. Todo queda guardado como una conversación más.
 */
export default function Llamada({ onColgar, onPreguntar, onFuente, abrirFuenteSola }) {
  const reducir = useReducedMotion()
  const [estado, setEstado] = useState('conectando')
  const [oido, setOido] = useState('')
  const [turno, setTurno] = useState(null) // { pregunta, respuesta?, cita?, mensajeId? }
  const [subtitulo, setSubtitulo] = useState('')
  const [silenciado, setSilenciado] = useState(false)
  const [fallo, setFallo] = useState('') // código del navegador cuando no reconoce la voz
  const [segundos, setSegundos] = useState(0)

  // Refs: el bucle de la llamada vive fuera del ciclo de render.
  const preguntarRef = useRef(onPreguntar)
  const fuenteRef = useRef(onFuente)
  const colgarRef = useRef(onColgar)
  preguntarRef.current = onPreguntar
  fuenteRef.current = onFuente
  colgarRef.current = onColgar
  const fuenteSolaRef = useRef(abrirFuenteSola)
  fuenteSolaRef.current = abrirFuenteSola
  const silenciadoRef = useRef(false)
  const despertar = useRef(null)
  const actual = useRef(null) // cancela lo que esté sonando o escuchando
  const estadoRef = useRef('conectando')

  const nivel = useMotionValue(0)
  const suave = useSpring(nivel, { stiffness: 300, damping: 22 })
  const escala = useTransform(suave, [0, 1], [1, 1.32])
  const halo = useTransform(suave, [0, 1], [0.18, 0.55])

  useEffect(() => {
    const t = setInterval(() => setSegundos((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    let vivo = true
    let stream = null
    let ctx = null
    let microfono = null
    let salida = null
    let cuadro = 0

    const cambiar = (e) => {
      estadoRef.current = e
      setEstado(e)
    }

    const decir = async (texto, { estadoDurante = 'hablando', mostrar = true } = {}) => {
      if (!vivo) return
      cambiar(estadoDurante)
      if (mostrar) setSubtitulo(texto)
      const audio = await audioDeFrase(texto)
      if (!vivo) return
      const h = reproducir(audio, texto, { ctx, analizador: salida })
      actual.current = h.detener
      await h.promesa
    }

    const medir = () => {
      const buffer = new Uint8Array(512)
      const paso = () => {
        const e = estadoRef.current
        const fuente = e === 'escuchando' ? microfono : e === 'hablando' || e === 'pensando' ? salida : null
        nivel.set(nivelDe(fuente, buffer))
        cuadro = requestAnimationFrame(paso)
      }
      cuadro = requestAnimationFrame(paso)
    }

    const bucle = async () => {
      audioDeFrase(FRASES.saludo) // se pide mientras el navegador pregunta por el micrófono
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      } catch {
        if (vivo) cambiar('sin-permiso')
        return
      }
      if (!vivo) return stream.getTracks().forEach((t) => t.stop())
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)()
        microfono = ctx.createAnalyser()
        ctx.createMediaStreamSource(stream).connect(microfono) // nunca a los parlantes
        salida = ctx.createAnalyser()
        salida.connect(ctx.destination)
        if (!reducir) medir()
      } catch {
        ctx = null
      }

      await decir(FRASES.saludo)
      // El resto de frases fijas se piden ya, en orden, para que suenen sin espera.
      ;(async () => {
        for (const f of [...FRASES.relleno, FRASES.sigues, FRASES.error, FRASES.adios, FRASES.sinVoz]) if (vivo) await audioDeFrase(f)
      })()

      // Antes, la llamada se quedaba en "Te escucho" para siempre si el navegador no podía
      // reconocer la voz. Ahora Tomo lo dice y explica qué hacer.
      const sinVoz = async (codigo) => {
        console.warn('Llamada: el navegador no reconoce la voz:', codigo)
        setFallo(codigo)
        await decir(FRASES.sinVoz, { mostrar: false })
        if (vivo) cambiar('sin-voz')
      }

      const buffer = new Uint8Array(512)
      let silencios = 0
      let sordos = 0 // turnos seguidos en que se oyó voz pero el navegador no dio texto
      while (vivo) {
        if (silenciadoRef.current) {
          cambiar('silenciado')
          await new Promise((r) => (despertar.current = r))
          continue
        }
        cambiar('escuchando')
        setOido('')
        let muestras = 0
        const oreja = microfono
          ? setInterval(() => {
              if (nivelDe(microfono, buffer) > NIVEL_DE_VOZ) muestras += 1
            }, 100)
          : null
        const h = escuchar({ alParcial: setOido })
        actual.current = h.cancelar
        let texto
        try {
          texto = await h.promesa
        } catch (error) {
          if (!vivo) return
          if (error?.tipo === 'voz') await sinVoz(error.codigo)
          else cambiar('sin-permiso')
          return
        } finally {
          clearInterval(oreja)
        }
        if (!vivo) return
        if (texto === null) continue // silenciado o interrumpido
        // Se oyó hablar ~1 s y el navegador no dio nada, dos veces: falla sin avisar.
        sordos = !texto && muestras >= MUESTRAS_DE_VOZ ? sordos + 1 : 0
        if (sordos >= 2) {
          await sinVoz('sin-texto')
          return
        }
        if (!texto) {
          silencios += 1
          if (silencios === 2) await decir(FRASES.sigues)
          if (silencios >= 4) {
            await decir(FRASES.adios)
            if (vivo) colgarRef.current()
            return
          }
          continue
        }
        silencios = 0

        cambiar('pensando')
        setTurno({ pregunta: texto })
        setSubtitulo('')
        // Si la búsqueda tarda, Tomo lo dice (como una persona que hojea el reglamento).
        // Con un saludo o un "no, gracias" no hay búsqueda: no se dice nada.
        let relleno = null
        const temporizador = esCharla(texto)
          ? null
          : setTimeout(() => {
              relleno = decir(al(FRASES.relleno), { estadoDurante: 'pensando', mostrar: false })
            }, 1200)
        let r = null
        try {
          r = await preguntarRef.current(texto)
        } catch {
          r = null
        }
        clearTimeout(temporizador)
        if (relleno) await relleno
        if (!vivo) return
        if (!r) {
          await decir(FRASES.error)
          continue
        }

        const cita = r.sinInformacion ? null : r.citas?.[0] || null
        setTurno({ pregunta: texto, respuesta: r.respuesta, cita, mensajeId: r.id })
        setSubtitulo(r.respuesta)
        if (cita && fuenteSolaRef.current) fuenteRef.current(r.id, cita.id)
        cambiar('hablando')
        const voz = reproducir(r.audio, r.respuesta, { ctx, analizador: salida })
        actual.current = voz.detener
        await voz.promesa
        if (r.fin) {
          // "Ya podemos dejarlo hasta aquí": Tomo ya se despidió, se cuelga.
          if (vivo) colgarRef.current()
          return
        }
        if (r.pausa) {
          cambiar('pausa')
          await esperar(r.pausa * 1000)
        }
        await esperar(250)
      }
    }

    bucle()
    return () => {
      vivo = false
      actual.current?.()
      despertar.current?.()
      cancelAnimationFrame(cuadro)
      stream?.getTracks().forEach((t) => t.stop())
      ctx?.close().catch(() => {})
    }
  }, [nivel, reducir])

  const alternarMicrofono = () => {
    const nuevo = !silenciado
    setSilenciado(nuevo)
    silenciadoRef.current = nuevo
    if (nuevo && estadoRef.current === 'escuchando') actual.current?.()
    if (!nuevo) despertar.current?.()
  }

  const interrumpir = () => actual.current?.()

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') colgarRef.current()
      else if (e.key === ' ' && estadoRef.current === 'hablando') {
        e.preventDefault()
        interrumpir()
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  const pose = estado === 'pensando' ? 'busca' : estado === 'escuchando' ? 'lee' : 'saluda'
  const texto = estado === 'escuchando' ? oido : estado === 'pensando' ? turno?.pregunta : subtitulo

  return (
    <motion.section
      role="dialog"
      aria-label="Llamada con Tomo"
      className="absolute inset-0 z-30 flex flex-col bg-fondo"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <header className="flex items-center justify-center gap-2 pt-6 text-[0.8125rem] text-tinta-3">
        <span className="relative flex size-2">
          <span className="absolute inset-0 animate-ping rounded-full bg-tinta-3/60" />
          <span className="relative size-2 rounded-full bg-tinta-2" />
        </span>
        <span>Llamada con Tomo</span>
        <span className="font-mono tabular-nums">{reloj(segundos)}</span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-6">
        <div className="relative grid size-44 place-items-center">
          <motion.span
            aria-hidden="true"
            className="absolute size-44 rounded-full border-2 border-tinta"
            style={{ scale: escala, opacity: halo }}
          />
          <motion.span
            aria-hidden="true"
            className="absolute size-44 rounded-full bg-tinta/[0.04]"
            style={{ scale: escala }}
          />
          <Tomo pose={pose} tamano={136} gesto={estado === 'pensando' ? 'leer' : estado === 'conectando' ? 'flotar' : null} entrada />
        </div>

        <p aria-live="polite" className="kicker">
          {ROTULOS[estado]}
        </p>

        <div className="flex min-h-[7.5rem] w-full max-w-[34rem] flex-col items-center gap-3 text-center">
          <AnimatePresence mode="wait">
            <motion.p
              key={`${estado}-${estado === 'hablando' ? subtitulo.slice(0, 20) : ''}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className={`line-clamp-5 text-balance leading-relaxed ${
                estado === 'hablando' ? 'text-[1.0625rem] text-tinta' : 'text-[1rem] text-tinta-2'
              }`}
            >
              {estado === 'sin-permiso'
                ? 'Permite el micrófono en tu navegador para hablar con Tomo.'
                : estado === 'sin-voz'
                  ? 'Tu navegador no pudo convertir tu voz en texto. Prueba la llamada en Chrome o Edge, o cuelga y escríbele tu pregunta a Tomo.'
                  : texto || (estado === 'escuchando' ? 'Habla cuando quieras…' : '')}
            </motion.p>
          </AnimatePresence>

          {estado === 'sin-voz' && fallo && (
            <p className="font-mono text-[0.75rem] text-tinta-3">Código del navegador: {fallo}</p>
          )}

          {turno?.cita && estado === 'hablando' && (
            <motion.button
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => onFuente(turno.mensajeId, turno.cita.id)}
              className="inline-flex items-center gap-1.5 rounded-chip border border-linea bg-superficie px-3 py-1.5 font-mono text-[0.75rem] text-tinta-2 transition-colors hover:border-tinta-3 hover:text-tinta"
            >
              {etiquetaCita(turno.cita)}
              <ArrowUpRight size={14} />
            </motion.button>
          )}
        </div>
      </div>

      <footer className="flex items-center justify-center gap-5 pb-10 pt-4">
        <button
          onClick={alternarMicrofono}
          aria-pressed={silenciado}
          aria-label={silenciado ? 'Activar micrófono' : 'Silenciar micrófono'}
          className={`grid size-14 place-items-center rounded-full border transition-colors ${
            silenciado ? 'border-tinta bg-tinta text-fondo' : 'border-linea bg-superficie text-tinta-2 hover:text-tinta'
          }`}
        >
          {silenciado ? <MicOff size={22} /> : <Mic size={22} />}
        </button>
        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={onColgar}
          aria-label="Colgar"
          className="grid size-16 place-items-center rounded-full bg-[#DC2626] text-white shadow-composer transition-opacity hover:opacity-90"
        >
          <PhoneOff size={24} />
        </motion.button>
        <button
          onClick={interrumpir}
          disabled={estado !== 'hablando'}
          aria-label="Interrumpir a Tomo"
          title="Interrumpir (barra espaciadora)"
          className="grid size-14 place-items-center rounded-full border border-linea bg-superficie text-tinta-2 transition-colors hover:text-tinta disabled:opacity-35"
        >
          <Hand size={22} />
        </button>
      </footer>
    </motion.section>
  )
}
