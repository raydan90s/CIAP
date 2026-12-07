import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Check, ChevronDown, Copy, RefreshCw, Square, ThumbsDown, ThumbsUp, Volume2 } from 'lucide-react'
import Tomo from './Tomo.jsx'
import { numeroArticulo, paginas, textoParaCopiar, tituloArticulo } from '../lib/formato.js'
import { DISPONIBLES, nombreCorto } from '../lib/reglamentos.js'
import { callar, leerEnVozAlta, puedeLeer } from '../lib/voz.js'

const entrada = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 420, damping: 34 },
}

function Marca({ n, activa, onClick }) {
  return (
    <button
      onClick={onClick}
      aria-label={`Ver fuente ${n}`}
      className={`ml-1 align-baseline text-[0.75rem] font-bold transition-colors ${activa ? 'text-acento underline underline-offset-2' : 'text-acento/80 hover:text-acento'}`}
    >
      [{n}]
    </button>
  )
}

function Cuerpo({ m, fuenteActiva, onFuente }) {
  const segmentos = m.segmentos?.length ? m.segmentos : [{ texto: m.respuesta, fuentes: [] }]
  return (
    <p className="whitespace-pre-wrap text-[1rem] leading-[1.65] text-tinta">
      {segmentos.map((s, i) => {
        if (!s.fuentes.length) return <span key={i}>{s.texto}</span>
        // La última palabra viaja pegada a sus marcas [n] para que nunca queden solas en una línea.
        const texto = s.texto.replace(/\s+$/, '')
        const corte = texto.search(/\S+$/)
        const resto = s.texto.slice(texto.length)
        return (
          <span key={i}>
            {texto.slice(0, corte)}
            <span className="whitespace-nowrap">
              {texto.slice(corte)}
              {s.fuentes.map((n) => (
                <Marca key={n} n={n} activa={fuenteActiva === n} onClick={() => onFuente(n)} />
              ))}
            </span>
            {resto}
          </span>
        )
      })}
    </p>
  )
}

/** Fuentes como notas al pie: cerradas por defecto; "Ver" las abre y "Ocultar" las cierra. */
function Fuentes({ citas, activa, onFuente }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <div className="mt-4 border-t border-linea pt-1.5">
      <button onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} className="flex w-full items-center gap-2.5 py-1.5 text-left">
        <span className="kicker shrink-0">Fuentes · {citas.length}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-tinta-2">{abierto ? '' : citas.map(numeroArticulo).join(' · ')}</span>
        <span className="text-[0.8125rem] text-tinta-3">{abierto ? 'Ocultar' : 'Ver'}</span>
        <motion.span animate={{ rotate: abierto ? 180 : 0 }} transition={{ duration: 0.2 }} className="text-tinta-3">
          <ChevronDown size={16} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.ol
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            {citas.map((c) => {
              const esActiva = activa === c.id
              const titulo = tituloArticulo(c) || c.titulo
              return (
                <li key={c.id}>
                  <button
                    onClick={() => onFuente(c.id)}
                    className="group flex min-h-11 w-full items-center gap-3 rounded-chip py-1.5 text-left sm:min-h-9"
                  >
                    <span className={`w-4 shrink-0 font-mono text-xs ${esActiva ? 'font-bold text-acento' : 'text-tinta-3'}`}>{c.id}</span>
                    <span className={`shrink-0 font-mono text-xs ${esActiva ? 'text-acento' : 'text-tinta-2'}`}>{numeroArticulo(c)}</span>
                    <span className={`min-w-0 flex-1 truncate text-[0.8125rem] ${esActiva ? 'font-medium text-tinta' : 'text-tinta-2 group-hover:text-tinta'}`}>{titulo}</span>
                    <span className="hidden shrink-0 font-mono text-xs text-tinta-3 sm:inline">
                      {nombreCorto(c.documento, c.titulo)} · {paginas(c)}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-tinta-3 sm:hidden">{paginas(c)}</span>
                    <ArrowUpRight size={14} className={esActiva ? 'text-acento' : 'text-tinta-3 group-hover:text-tinta-2'} />
                  </button>
                </li>
              )
            })}
          </motion.ol>
        )}
      </AnimatePresence>
    </div>
  )
}

const FRASES_CARGA = ['Buscando en los reglamentos…', 'Leyendo los artículos…', 'Armando tu respuesta…']

function Cargando() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(x + 1, FRASES_CARGA.length - 1)), 1400)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="flex items-center gap-3 py-1" role="status">
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((d) => (
          <motion.span
            key={d}
            className="size-1.5 rounded-full bg-acento"
            animate={{ opacity: [0.25, 1, 0.25] }}
            transition={{ duration: 1.1, repeat: Infinity, delay: d * 0.18 }}
          />
        ))}
      </span>
      <AnimatePresence mode="wait">
        <motion.span
          key={i}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
          className="text-[0.8125rem] text-tinta-2"
        >
          {FRASES_CARGA[i]}
        </motion.span>
      </AnimatePresence>
    </div>
  )
}

function SinInformacion({ texto }) {
  return (
    <div className="flex flex-col items-center px-4 py-3 text-center">
      <Tomo pose="busca" tamano={96} gesto="dudar" entrada />
      <p className="mt-3 max-w-sm text-[0.9375rem] font-medium text-tinta">{texto}</p>
      <p className="mt-1.5 max-w-sm text-[0.8125rem] text-tinta-2">
        Busqué en {DISPONIBLES.map((r) => r.nombre).join(', ')}. Prueba a preguntarlo de otra forma o con el nombre del trámite.
      </p>
    </div>
  )
}

function Acciones({ m, onOpinion, vozAlta }) {
  const [copiado, setCopiado] = useState(false)
  const [leyendo, setLeyendo] = useState(false)
  useEffect(() => () => callar(), [])
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoParaCopiar(m))
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1600)
    } catch {
      /* sin permiso de portapapeles */
    }
  }
  const escuchar = () => {
    if (leyendo) {
      callar()
      setLeyendo(false)
    } else {
      setLeyendo(true)
      leerEnVozAlta(m.respuesta, () => setLeyendo(false))
    }
  }
  const boton = 'grid size-8 place-items-center rounded-[10px] text-tinta-3 transition-colors hover:bg-hilo hover:text-tinta'
  return (
    <div className="mt-1.5 flex items-center gap-0.5 pl-1">
      {m.opinion === undefined ? (
        <>
          <span className="mr-1.5 text-[0.8125rem] text-tinta-3">¿Te sirvió?</span>
          <motion.button whileTap={{ scale: 0.85 }} onClick={() => onOpinion(true)} className={boton} aria-label="Me sirvió">
            <ThumbsUp size={16} />
          </motion.button>
          <motion.button whileTap={{ scale: 0.85 }} onClick={() => onOpinion(false)} className={boton} aria-label="No me sirvió">
            <ThumbsDown size={16} />
          </motion.button>
        </>
      ) : (
        <motion.span initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} className="mr-1.5 text-[0.8125rem] text-tinta-3">
          {m.opinion ? 'Gracias, nos ayuda a mejorar.' : 'Gracias. Lo revisaremos.'}
        </motion.span>
      )}
      <motion.button whileTap={{ scale: 0.85 }} onClick={copiar} className={boton} aria-label="Copiar respuesta con fuentes">
        {copiado ? <Check size={16} className="text-acento" /> : <Copy size={16} />}
      </motion.button>
      {puedeLeer && vozAlta && (
        <motion.button whileTap={{ scale: 0.85 }} onClick={escuchar} className={boton} aria-label={leyendo ? 'Detener lectura' : 'Escuchar respuesta'}>
          {leyendo ? <Square size={14} /> : <Volume2 size={16} />}
        </motion.button>
      )}
    </div>
  )
}

export default function Mensaje({ mensaje: m, fuenteActiva, onFuente, onOpinion, onReintentar, mostrarFuentes, vozAlta }) {
  if (m.rol === 'usuario') {
    return (
      <motion.div {...entrada} className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-primario px-[18px] py-3 text-[1rem] leading-relaxed text-primario-texto sm:max-w-[75%]">
          {m.texto}
        </div>
      </motion.div>
    )
  }

  const cargando = m.estado === 'cargando'
  return (
    <motion.div {...entrada} className="flex gap-3">
      <Tomo pose={cargando ? 'lee' : 'saluda'} tamano={34} gesto={cargando ? 'leer' : null} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        {cargando && <Cargando />}

        {m.estado === 'error' && (
          <div className="flex flex-wrap items-center gap-3 py-1 text-[0.875rem] text-peligro">
            <span>{m.error}</span>
            <button onClick={onReintentar} className="inline-flex items-center gap-1.5 font-medium underline-offset-2 hover:underline">
              <RefreshCw size={14} /> Reintentar
            </button>
          </div>
        )}

        {m.estado === 'listo' && (
          <>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="text-[0.8125rem] font-medium text-tinta">Tomo</span>
              {!m.sinInformacion && m.citas?.length > 0 && (
                <span className="font-mono text-xs text-tinta-3">
                  leyó {m.citas.length} {m.citas.length === 1 ? 'artículo' : 'artículos'}
                  {m.ms ? ` · ${(m.ms / 1000).toFixed(1).replace('.', ',')} s` : ''}
                </span>
              )}
            </div>
            {m.sinInformacion ? (
              <SinInformacion texto={m.respuesta} />
            ) : (
              <div className="rounded-panel rounded-tl-md bg-superficie px-5 py-4 shadow-tarjeta">
                <Cuerpo m={m} fuenteActiva={fuenteActiva} onFuente={onFuente} />
                {mostrarFuentes && m.citas?.length > 0 && <Fuentes citas={m.citas} activa={fuenteActiva} onFuente={onFuente} />}
              </div>
            )}
            {!m.sinInformacion && <Acciones m={m} onOpinion={onOpinion} vozAlta={vozAlta} />}
          </>
        )}
      </div>
    </motion.div>
  )
}
