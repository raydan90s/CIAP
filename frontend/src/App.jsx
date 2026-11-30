import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, FlaskConical, PanelRightOpen, RotateCcw } from 'lucide-react'
import { enviarOpinion, modoDemo, preguntar } from './lib/api.js'
import Bienvenida from './components/Bienvenida.jsx'
import Compositor from './components/Compositor.jsx'
import Mensaje from './components/Mensaje.jsx'
import PanelFuentes from './components/PanelFuentes.jsx'

let contador = 0
const nuevoId = () => `m${++contador}`

export default function App() {
  const [mensajes, setMensajes] = useState([])
  const [sessionId, setSessionId] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  // Qué mensaje del asistente alimenta el panel y qué fuente está resaltada.
  const [seleccion, setSeleccion] = useState({ mensajeId: null, fuenteId: null, vista: 'fuentes' })
  const [panelMovil, setPanelMovil] = useState(false)
  const finRef = useRef(null)

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [mensajes])

  const mensajePanel =
    mensajes.find((m) => m.id === seleccion.mensajeId) ||
    [...mensajes].reverse().find((m) => m.rol === 'asistente' && m.estado === 'listo')

  const enviar = useCallback(
    async (texto) => {
      const pregunta = texto.trim()
      if (!pregunta || ocupado) return
      const idUsuario = nuevoId()
      const idAsistente = nuevoId()
      setMensajes((ms) => [
        ...ms,
        { id: idUsuario, rol: 'usuario', texto: pregunta },
        { id: idAsistente, rol: 'asistente', estado: 'cargando', pregunta, usuarioId: idUsuario },
      ])
      setOcupado(true)
      try {
        const r = await preguntar(pregunta, sessionId)
        setSessionId(r.sessionId || null)
        setMensajes((ms) => ms.map((m) => (m.id === idAsistente ? { ...m, ...r, estado: 'listo' } : m)))
        setSeleccion({ mensajeId: idAsistente, fuenteId: null, vista: 'fuentes' })
      } catch (e) {
        setMensajes((ms) => ms.map((m) => (m.id === idAsistente ? { ...m, estado: 'error', error: e.message } : m)))
      } finally {
        setOcupado(false)
      }
    },
    [ocupado, sessionId],
  )

  const reintentar = (m) => {
    setMensajes((ms) => ms.filter((x) => x.id !== m.id && x.id !== m.usuarioId))
    enviar(m.pregunta)
  }

  const abrirFuente = (mensajeId, fuenteId, vista = 'fuentes') => {
    setSeleccion({ mensajeId, fuenteId, vista })
    setPanelMovil(true)
  }

  const opinar = async (m, util) => {
    setMensajes((ms) => ms.map((x) => (x.id === m.id ? { ...x, opinion: util } : x)))
    try {
      await enviarOpinion({ util, pregunta: m.pregunta, respuesta: m.respuesta, sessionId })
    } catch {
      /* la opinión es opcional: si falla no se interrumpe el chat */
    }
  }

  const nuevaConversacion = () => {
    setMensajes([])
    setSessionId(null)
    setSeleccion({ mensajeId: null, fuenteId: null, vista: 'fuentes' })
    setPanelMovil(false)
  }

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
        <div className="grid size-9 place-items-center rounded-xl bg-marca-600 text-white">
          <BookOpen size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold sm:text-base">Asistente de Reglamentos</h1>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">Respuestas con documento, artículo y página</p>
        </div>
        {modoDemo && (
          <span
            title="Sin VITE_API_URL: las respuestas son de ejemplo"
            className="hidden items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 sm:flex dark:bg-amber-500/15 dark:text-amber-300"
          >
            <FlaskConical size={13} /> Modo demo
          </span>
        )}
        <button
          onClick={nuevaConversacion}
          disabled={!mensajes.length}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <RotateCcw size={15} /> <span className="hidden sm:inline">Nueva conversación</span>
        </button>
        <button
          onClick={() => setPanelMovil(true)}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="Ver fuentes"
        >
          <PanelRightOpen size={18} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
              {mensajes.length === 0 ? (
                <Bienvenida onElegir={enviar} />
              ) : (
                mensajes.map((m) => (
                  <Mensaje
                    key={m.id}
                    mensaje={m}
                    activo={m.id === mensajePanel?.id}
                    fuenteActiva={m.id === mensajePanel?.id ? seleccion.fuenteId : null}
                    onFuente={(fuenteId) => abrirFuente(m.id, fuenteId)}
                    onOpinion={(util) => opinar(m, util)}
                    onReintentar={() => reintentar(m)}
                  />
                ))
              )}
              <div ref={finRef} />
            </div>
          </div>
          <Compositor onEnviar={enviar} ocupado={ocupado} />
        </main>

        <PanelFuentes
          mensaje={mensajePanel}
          fuenteId={seleccion.fuenteId}
          vista={seleccion.vista}
          abiertoMovil={panelMovil}
          onCerrarMovil={() => setPanelMovil(false)}
          onElegir={(fuenteId, vista) => mensajePanel && setSeleccion({ mensajeId: mensajePanel.id, fuenteId, vista })}
          onVista={(vista) => setSeleccion((s) => ({ ...s, vista }))}
        />
      </div>
    </div>
  )
}
