import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { ArrowUpRight, X } from 'lucide-react'
import { cuerpoArticulo, paginas, tituloArticulo, urlDocumento } from '../lib/formato.js'
import { nombreCorto } from '../lib/reglamentos.js'

function Contenido({ cita, onCerrar }) {
  const titulo = tituloArticulo(cita)
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 px-6 pb-2 pt-5">
        <p className="kicker">Fuente {cita.id}</p>
        <button onClick={onCerrar} aria-label="Cerrar fuente" className="boton-icono -mr-2">
          <X size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        <h2 className="font-display text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-tinta">
          {!cita.articulo ? cita.titulo : /^\d/.test(cita.articulo) ? `Artículo ${cita.articulo}` : cita.articulo}
        </h2>
        {titulo && <p className="mt-1 text-[0.9375rem] font-medium text-tinta-2">{titulo}</p>}
        <p className="mt-2 font-mono text-[0.75rem] text-tinta-3">
          {nombreCorto(cita.documento, cita.titulo)} · {paginas(cita)}
        </p>
        <blockquote className="mt-5 border-l-[3px] border-primario pl-4 text-[0.9375rem] leading-[1.7] text-tinta-2 dark:border-acento">
          {cuerpoArticulo(cita)}
        </blockquote>
        <a
          href={urlDocumento(cita)}
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex items-center gap-1.5 text-[0.875rem] font-semibold text-acento underline-offset-4 hover:underline"
        >
          Abrir el PDF en la página {cita.pagina}
          <ArrowUpRight size={16} />
        </a>
      </div>
    </div>
  )
}

/**
 * Texto literal del artículo citado. En escritorio es una columna a la derecha (sin fondo,
 * separada por una línea); en el celular, una hoja que sube desde abajo y se cierra
 * arrastrándola.
 */
export default function PanelFuente({ cita, onCerrar, movil }) {
  const arrastre = useDragControls()
  if (movil) {
    return (
      <AnimatePresence>
        {cita && (
          <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-[#111C33]/35" onClick={onCerrar} />
            <motion.div
              role="dialog"
              aria-label={`Fuente ${cita.id}`}
              className="absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-hidden rounded-t-marco bg-superficie shadow-composer"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}
              drag="y"
              dragControls={arrastre}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => (info.offset.y > 120 || info.velocity.y > 500) && onCerrar()}
            >
              <div onPointerDown={(e) => arrastre.start(e)} className="cursor-grab touch-none pb-1 pt-2.5" aria-hidden="true">
                <div className="mx-auto h-1 w-10 rounded-full bg-linea" />
              </div>
              <div className="max-h-[calc(82dvh-14px)] overflow-y-auto">
                <Contenido cita={cita} onCerrar={onCerrar} />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    )
  }

  return (
    <AnimatePresence initial={false}>
      {cita && (
        <motion.aside
          key="panel"
          aria-label={`Fuente ${cita.id}`}
          className="h-full shrink-0 overflow-hidden border-l border-linea"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 400, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 36 }}
        >
          <div className="h-full w-[400px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${cita.documento}-${cita.id}-${cita.pagina}`}
                className="h-full"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.18 }}
              >
                <Contenido cita={cita} onCerrar={onCerrar} />
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
