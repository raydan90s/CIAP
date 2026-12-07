import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, X } from 'lucide-react'
import Modal from './Modal.jsx'
import Tomo from './Tomo.jsx'
import { enviarOpinion } from '../lib/api.js'
import { REGLAMENTOS } from '../lib/reglamentos.js'

export const SECCIONES_AYUDA = [
  ['inicio', 'Cómo funciona'],
  ['reportar', 'Reportar un error'],
  ['atajos', 'Atajos de teclado'],
  ['acerca', 'Acerca de Tomo'],
]

const PASOS = [
  ['Pregunta con tus palabras', 'Escribe o dicta tu duda como se la dirías a un compañero.'],
  ['Tomo busca en los reglamentos', 'Lee solo los documentos oficiales de ESPOL que tiene cargados; no busca en internet.'],
  ['Revisa la fuente', 'Cada idea lleva un número [1]. Tócalo para ver el artículo exacto y abrir el PDF en esa página.'],
]

const PREGUNTAS = [
  ['¿Puedo confiar en las respuestas?', 'Tomo solo responde con lo que dice el reglamento y siempre te muestra el artículo. Aun así, para trámites importantes confirma con tu unidad académica o Secretaría.'],
  ['¿Por qué a veces dice «No tengo esa información»?', 'Porque el tema no está en los reglamentos cargados. Preferimos decirlo antes que inventar una respuesta.'],
  ['¿Qué reglamentos conoce?', `Hoy: ${REGLAMENTOS.filter((r) => r.disponible).map((r) => r.nombre).join(', ')}. Pronto: ${REGLAMENTOS.filter((r) => !r.disponible).map((r) => r.corto).join(', ')}.`],
  ['¿Guardan mis conversaciones?', 'Tu historial, preferencias y memoria viven solo en este navegador. Puedes borrarlo todo en Configuración → Datos y privacidad.'],
]

const ATAJOS = [
  ['/', 'Escribir una pregunta'],
  ['Enter', 'Enviar'],
  ['Shift + Enter', 'Nueva línea'],
  ['Ctrl + Shift + O', 'Nueva conversación'],
  ['Esc', 'Cerrar paneles y ventanas'],
]

function Pregunta({ pregunta, respuesta }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <div className="border-b border-linea">
      <button onClick={() => setAbierta((a) => !a)} aria-expanded={abierta} className="flex w-full items-center gap-4 py-4 text-left">
        <span className="flex-1 text-[0.9375rem] font-medium text-tinta">{pregunta}</span>
        <motion.span animate={{ rotate: abierta ? 180 : 0 }} className="text-tinta-3">
          <ChevronDown size={18} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {abierta && (
          <motion.p
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden pr-8 text-[0.875rem] leading-relaxed text-tinta-2"
          >
            <span className="block pb-4">{respuesta}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

function Inicio() {
  return (
    <>
      <ol className="grid gap-6 sm:grid-cols-3">
        {PASOS.map(([titulo, texto], i) => (
          <li key={titulo}>
            <p className="font-mono text-[0.75rem] font-semibold text-acento">0{i + 1}</p>
            <p className="mt-2 text-[0.9375rem] font-semibold text-tinta">{titulo}</p>
            <p className="mt-1 text-[0.8125rem] leading-relaxed text-tinta-2">{texto}</p>
          </li>
        ))}
      </ol>
      <p className="kicker mt-10">Preguntas frecuentes</p>
      <div className="mt-1">
        {PREGUNTAS.map(([p, r]) => (
          <Pregunta key={p} pregunta={p} respuesta={r} />
        ))}
      </div>
    </>
  )
}

function Reportar() {
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState('listo') // listo | enviando | enviado | error
  const enviar = async (e) => {
    e.preventDefault()
    if (!texto.trim()) return
    setEstado('enviando')
    try {
      await enviarOpinion({ util: false, pregunta: '[reporte desde Ayuda]', respuesta: '-', comentario: texto.trim() })
      setEstado('enviado')
      setTexto('')
    } catch {
      setEstado('error')
    }
  }
  if (estado === 'enviado') {
    return (
      <div className="flex flex-col items-center py-10 text-center">
        <Tomo pose="saluda" tamano={96} gesto="flotar" entrada />
        <p className="mt-4 flex items-center gap-2 text-[1rem] font-semibold text-tinta">
          <Check size={18} /> Gracias, lo revisaremos.
        </p>
        <button onClick={() => setEstado('listo')} className="mt-4 text-[0.875rem] font-medium text-acento hover:underline">
          Reportar otra cosa
        </button>
      </div>
    )
  }
  return (
    <form onSubmit={enviar}>
      <p className="text-[0.875rem] leading-relaxed text-tinta-2">
        ¿Una respuesta incorrecta, una fuente que no corresponde o algo que no funciona? Cuéntanos qué pasó. No incluyas datos personales.
      </p>
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        maxLength={500}
        rows={5}
        aria-label="Describe el error"
        placeholder="Pregunté… y Tomo respondió…"
        className="mt-4 w-full resize-none rounded-panel border border-linea bg-superficie px-4 py-3 text-[0.9375rem] text-tinta placeholder:text-tinta-3"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="font-mono text-[0.75rem] text-tinta-3">{texto.length}/500</span>
        <div className="flex items-center gap-3">
          {estado === 'error' && <span className="text-[0.8125rem] text-peligro">No se pudo enviar. Intenta otra vez.</span>}
          <button
            type="submit"
            disabled={!texto.trim() || estado === 'enviando'}
            className="rounded-chip bg-primario px-4 py-2.5 text-[0.875rem] font-semibold text-primario-texto transition-colors hover:bg-primario-hover disabled:opacity-40"
          >
            {estado === 'enviando' ? 'Enviando…' : 'Enviar reporte'}
          </button>
        </div>
      </div>
    </form>
  )
}

function Atajos() {
  return (
    <ul>
      {ATAJOS.map(([tecla, accion]) => (
        <li key={tecla} className="flex items-center justify-between border-b border-linea py-3.5 text-[0.9375rem]">
          <span className="text-tinta">{accion}</span>
          <span className="flex gap-1">
            {tecla.split(' + ').map((t) => (
              <kbd key={t} className="rounded-lg border border-linea px-2 py-0.5 font-mono text-[0.75rem] text-tinta-2">
                {t}
              </kbd>
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Acerca() {
  return (
    <div>
      <div className="flex items-center gap-4">
        <Tomo pose="lee" tamano={88} gesto="leer" />
        <p className="text-[0.9375rem] leading-relaxed text-tinta-2">
          Tomo es un asistente que responde preguntas sobre los reglamentos de ESPOL, siempre con el artículo y la página. Lo hicimos como proyecto de
          admisión al Club de Inteligencia Artificial Politécnico (CIAP).
        </p>
      </div>
      <p className="kicker mt-8">Grupo 10 · IA aplicada en la nube</p>
      <ul className="mt-3 space-y-2 text-[0.9375rem] text-tinta">
        <li>Diego Parrales</li>
        <li>Alejandra Saquicela</li>
        <li>Isaac Quishpillo</li>
      </ul>
      <p className="mt-4 text-[0.8125rem] text-tinta-3">Mentores: Derek Guevara y Darwin.</p>
      <p className="mt-8 text-[0.8125rem] leading-relaxed text-tinta-3">
        No es un canal oficial de ESPOL. Ante cualquier duda, el texto del reglamento publicado es el que vale.
      </p>
    </div>
  )
}

const VISTAS = { inicio: Inicio, reportar: Reportar, atajos: Atajos, acerca: Acerca }

export default function Ayuda({ seccion, onSeccion, onCerrar }) {
  const Vista = VISTAS[seccion] || Inicio
  return (
    <Modal abierto={Boolean(seccion)} onCerrar={onCerrar} etiqueta="Ayuda" className="flex h-[min(40rem,100%)] max-w-[46rem] flex-col">
      <div className="flex items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7">
        <p className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-tinta">Ayuda</p>
        <button onClick={onCerrar} aria-label="Cerrar" className="boton-icono -mr-2">
          <X size={18} />
        </button>
      </div>
      <div role="tablist" className="mt-3 flex gap-5 overflow-x-auto border-b border-linea px-5 sm:px-8">
        {SECCIONES_AYUDA.map(([id, nombre]) => {
          const activa = id === seccion
          return (
            <button
              key={id}
              role="tab"
              aria-selected={activa}
              onClick={() => onSeccion(id)}
              className={`relative shrink-0 py-3 text-[0.875rem] transition-colors ${activa ? 'font-semibold text-tinta' : 'text-tinta-2 hover:text-tinta'}`}
            >
              {nombre}
              {activa && (
                <motion.span layoutId="pestana-ayuda" className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-primario dark:bg-acento" />
              )}
            </button>
          )
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={seccion} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            <Vista />
          </motion.div>
        </AnimatePresence>
      </div>
    </Modal>
  )
}
