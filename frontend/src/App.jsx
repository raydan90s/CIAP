import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Menu, SquarePen } from 'lucide-react'
import { enviarOpinion, modoDemo, preguntar } from './lib/api.js'
import { perfilParaApi, usePreferencias } from './lib/preferencias.jsx'
import { borrarConversacion, fijarConversacion, guardarConversacion, leerConversaciones, renombrarConversacion } from './lib/historial.js'
import { registrar } from './lib/uso.js'
import { nombreCorto } from './lib/reglamentos.js'
import { callar, leerEnVozAlta, puedeLeer } from './lib/voz.js'
import Ayuda from './components/Ayuda.jsx'
import BarraLateral from './components/BarraLateral.jsx'
import Bienvenida from './components/Bienvenida.jsx'
import Compositor from './components/Compositor.jsx'
import Configuracion from './components/Configuracion.jsx'
import Llamada from './components/Llamada.jsx'
import Mensaje from './components/Mensaje.jsx'
import PanelFuente from './components/PanelFuente.jsx'
import Tomo from './components/Tomo.jsx'

let contador = 0
const nuevoId = () => `m${Date.now().toString(36)}${++contador}`
const nuevaConversacionId = () => crypto.randomUUID?.() || `c${Date.now()}`

function useEscritorio() {
  const consulta = '(min-width: 1024px)'
  const [es, setEs] = useState(() => matchMedia(consulta).matches)
  useEffect(() => {
    const mq = matchMedia(consulta)
    const cambio = (e) => setEs(e.matches)
    mq.addEventListener('change', cambio)
    return () => mq.removeEventListener('change', cambio)
  }, [])
  return es
}

const escribiendo = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)

export default function App() {
  const { prefs } = usePreferencias()
  const escritorio = useEscritorio()
  const [conversacionId, setConversacionId] = useState(nuevaConversacionId)
  const [conversaciones, setConversaciones] = useState(leerConversaciones)
  const [mensajes, setMensajes] = useState([])
  const [sessionId, setSessionId] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [pausa, setPausa] = useState(0) // segundos que faltan para que Tomo vuelva a responder
  const [seleccion, setSeleccion] = useState(null) // { mensajeId, fuenteId }
  const [cajon, setCajon] = useState(false)
  const [config, setConfig] = useState(null) // pestaña abierta o null
  const [ayuda, setAyuda] = useState(null) // sección abierta o null
  const [llamada, setLlamada] = useState(false)
  const compositor = useRef(null)
  const finRef = useRef(null)

  useEffect(() => {
    if (mensajes.length) finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [mensajes])

  // Historial: se guarda cuando termina cada respuesta (no mientras carga).
  useEffect(() => {
    if (ocupado || !mensajes.some((m) => m.estado === 'listo')) return
    setConversaciones(guardarConversacion(conversacionId, mensajes))
  }, [mensajes, ocupado, conversacionId])

  useEffect(() => {
    if (pausa <= 0) return
    const t = setTimeout(() => setPausa((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [pausa])

  const cita = seleccion && mensajes.find((m) => m.id === seleccion.mensajeId)?.citas?.find((c) => c.id === seleccion.fuenteId)

  // En una llamada ({ voz: true }) devuelve la respuesta (con su audio) para que Tomo la diga;
  // el audio no se guarda en el historial.
  const enviar = useCallback(
    async (texto, { voz = false } = {}) => {
      const pregunta = texto.trim()
      if (!pregunta || ocupado) return null
      callar()
      const idUsuario = nuevoId()
      const idAsistente = nuevoId()
      setMensajes((ms) => [
        ...ms,
        { id: idUsuario, rol: 'usuario', texto: pregunta, ...(voz && { voz: true }) },
        { id: idAsistente, rol: 'asistente', estado: 'cargando', pregunta, usuarioId: idUsuario },
      ])
      setOcupado(true)
      const inicio = performance.now()
      try {
        // El tema de la última respuesta: con él, "más info" sigue la conversación.
        const anterior = mensajes.findLast((m) => m.rol === 'asistente' && m.tema)?.tema
        const { audio, ...r } = await preguntar(pregunta, sessionId, perfilParaApi(prefs), { voz, anterior })
        const ms = Math.round(performance.now() - inicio)
        setSessionId(r.sessionId || null)
        setPausa(r.pausa || 0)
        setMensajes((lista) => lista.map((m) => (m.id === idAsistente ? { ...m, ...r, ms, estado: 'listo' } : m)))
        registrar({
          tipo: 'pregunta',
          sinInformacion: Boolean(r.sinInformacion),
          documentos: [...new Set((r.citas || []).map((c) => nombreCorto(c.documento, c.titulo)))],
        })
        if (voz) return { ...r, audio, id: idAsistente }
        if (prefs.vozAlta && puedeLeer && r.respuesta) leerEnVozAlta(r.respuesta)
      } catch (e) {
        setMensajes((lista) => lista.map((m) => (m.id === idAsistente ? { ...m, estado: 'error', error: e.message } : m)))
      } finally {
        setOcupado(false)
      }
    },
    [ocupado, sessionId, prefs, mensajes],
  )

  const reintentar = (m) => {
    setMensajes((ms) => ms.filter((x) => x.id !== m.id && x.id !== m.usuarioId))
    enviar(m.pregunta)
  }

  const abrirFuente = (mensajeId, fuenteId) => {
    if (seleccion?.mensajeId === mensajeId && seleccion?.fuenteId === fuenteId) return setSeleccion(null)
    setSeleccion({ mensajeId, fuenteId })
    registrar({ tipo: 'fuente' })
  }

  const opinar = async (m, util) => {
    setMensajes((ms) => ms.map((x) => (x.id === m.id ? { ...x, opinion: util } : x)))
    registrar({ tipo: 'opinion', util })
    try {
      await enviarOpinion({ util, pregunta: m.pregunta, respuesta: m.respuesta, sessionId })
    } catch {
      /* la opinión es opcional: si falla no se interrumpe el chat */
    }
  }

  const colgar = useCallback(() => {
    setLlamada(false)
    registrar({ tipo: 'llamada' })
    requestAnimationFrame(() => compositor.current?.enfocar())
  }, [])

  const nuevaConversacion = useCallback(() => {
    callar()
    setMensajes([])
    setSessionId(null)
    setSeleccion(null)
    setCajon(false)
    setConversacionId(nuevaConversacionId())
    requestAnimationFrame(() => compositor.current?.enfocar())
  }, [])

  const abrirConversacion = (id) => {
    const c = conversaciones.find((x) => x.id === id)
    if (!c || ocupado) return
    callar()
    setConversacionId(c.id)
    setMensajes(c.mensajes)
    setSessionId(null) // la sesión de Bedrock caduca; la siguiente pregunta abre otra
    setSeleccion(null)
    setCajon(false)
  }

  const cerrarConfig = useCallback(() => setConfig(null), [])
  const cerrarAyuda = useCallback(() => setAyuda(null), [])
  const cerrarFuente = useCallback(() => setSeleccion(null), [])

  // Atajos: "/" para escribir, Ctrl+Shift+O nueva conversación, Esc cierra paneles.
  useEffect(() => {
    const tecla = (e) => {
      if (config || ayuda || llamada) return
      if (e.key === '/' && !escribiendo(document.activeElement)) {
        e.preventDefault()
        compositor.current?.enfocar()
      } else if (e.key.toLowerCase() === 'o' && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        e.preventDefault()
        nuevaConversacion()
      } else if (e.key === 'Escape') {
        setSeleccion(null)
        setCajon(false)
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [config, ayuda, llamada, nuevaConversacion])

  const barra = (
    <BarraLateral
      conversaciones={conversaciones}
      actualId={mensajes.length ? conversacionId : null}
      nombre={prefs.nombre}
      onNueva={nuevaConversacion}
      onAbrir={abrirConversacion}
      onRenombrar={(id, titulo) => setConversaciones(renombrarConversacion(id, titulo))}
      onFijar={(id, fijada) => setConversaciones(fijarConversacion(id, fijada))}
      onBorrar={(id) => {
        setConversaciones(borrarConversacion(id))
        if (id === conversacionId) nuevaConversacion()
      }}
      onConfig={(p) => {
        setCajon(false)
        setConfig(p)
      }}
      onAyuda={(s) => {
        setCajon(false)
        setAyuda(s)
      }}
      onCerrar={escritorio ? null : () => setCajon(false)}
    />
  )

  return (
    <div className="flex h-dvh overflow-hidden bg-fondo text-tinta">
      {escritorio && <div className="shrink-0">{barra}</div>}

      <AnimatePresence>
        {!escritorio && cajon && (
          <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40" onClick={() => setCajon(false)} />
            <motion.div
              className="absolute inset-y-0 left-0 shadow-composer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 40 }}
            >
              {barra}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="relative flex min-w-0 flex-1 flex-col">
        {!escritorio && (
          <header className="flex items-center gap-2 px-3 pb-1 pt-3">
            <button onClick={() => setCajon(true)} aria-label="Abrir menú" className="boton-icono size-11">
              <Menu size={22} />
            </button>
            <div className="flex flex-1 items-center justify-center gap-2">
              <Tomo pose="saluda" tamano={28} />
              <span className="font-display text-[1.0625rem] font-bold tracking-[-0.02em]">Tomo</span>
            </div>
            <button onClick={nuevaConversacion} aria-label="Nueva conversación" className="boton-icono size-11">
              <SquarePen size={20} />
            </button>
          </header>
        )}
        {modoDemo && (
          <p className="kicker absolute right-5 top-4 z-10 hidden lg:block" title="Sin VITE_API_URL: las respuestas son de ejemplo">
            Modo demo
          </p>
        )}

        <AnimatePresence>
          {llamada && (
            <Llamada
              onColgar={colgar}
              onPreguntar={(texto) => enviar(texto, { voz: true })}
              onFuente={(mensajeId, fuenteId) => setSeleccion({ mensajeId, fuenteId })}
              abrirFuenteSola={escritorio}
            />
          )}
        </AnimatePresence>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div
            className={`mx-auto flex w-full max-w-[45rem] flex-col gap-7 px-4 sm:px-6 ${
              mensajes.length ? 'py-6 lg:py-10' : 'my-auto py-4'
            }`}
          >
            {mensajes.length === 0 ? (
              <Bienvenida nombre={prefs.nombre} onElegir={enviar} />
            ) : (
              mensajes.map((m) => (
                <Mensaje
                  key={m.id}
                  mensaje={m}
                  fuenteActiva={seleccion?.mensajeId === m.id ? seleccion.fuenteId : null}
                  onFuente={(fuenteId) => abrirFuente(m.id, fuenteId)}
                  onOpinion={(util) => opinar(m, util)}
                  onReintentar={() => reintentar(m)}
                  mostrarFuentes={prefs.mostrarFuentes}
                  vozAlta={prefs.vozAlta}
                />
              ))
            )}
            {mensajes.length > 0 && <div ref={finRef} />}
          </div>
        </div>

        <div className="px-3 pb-3 pt-1 sm:px-6 sm:pb-5">
          <div className="mx-auto max-w-[45rem]">
            <Compositor
              ref={compositor}
              onEnviar={enviar}
              onLlamar={() => {
                callar()
                setLlamada(true)
              }}
              ocupado={ocupado || pausa > 0}
              placeholder={pausa > 0 ? `Tomo vuelve en ${pausa} s…` : mensajes.length ? 'Pregunta otra cosa…' : escritorio ? 'Escribe tu pregunta sobre el reglamento…' : 'Escribe tu pregunta…'}
            />
          </div>
        </div>
      </main>

      <PanelFuente cita={cita} onCerrar={cerrarFuente} movil={!escritorio} />

      <Configuracion pestana={config} onPestana={setConfig} onCerrar={cerrarConfig} />
      <Ayuda seccion={ayuda} onSeccion={setAyuda} onCerrar={cerrarAyuda} />
    </div>
  )
}
