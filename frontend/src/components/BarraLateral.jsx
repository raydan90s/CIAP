import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bug, ChevronRight, CircleHelp, Keyboard, LifeBuoy, PanelLeftClose, Settings, SlidersHorizontal, SquarePen } from 'lucide-react'
import Tomo from './Tomo.jsx'
import { REGLAMENTOS } from '../lib/reglamentos.js'
import { iniciales } from '../lib/formato.js'

const MAX_RECIENTES = 5 // Miller: pocos elementos, fáciles de recorrer

function Seccion({ titulo, children }) {
  return (
    <div className="mt-7">
      <p className="kicker px-3">{titulo}</p>
      <div className="mt-2 flex flex-col">{children}</div>
    </div>
  )
}

function ItemMenu({ icono: Icono, children, onClick, flecha, ...resto }) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-chip px-3 py-2.5 text-left text-[0.875rem] text-tinta hover:bg-hilo focus-visible:bg-hilo"
      {...resto}
    >
      <Icono size={18} className="shrink-0 text-tinta-2" />
      <span className="flex-1">{children}</span>
      {flecha && <ChevronRight size={16} className="text-tinta-3" />}
    </button>
  )
}

function MenuCuenta({ abierto, onCerrar, onConfig, onAyuda }) {
  const [ayuda, setAyuda] = useState(false)
  const caja = useRef(null)

  useEffect(() => {
    if (!abierto) return setAyuda(false)
    const fuera = (e) => !caja.current?.parentElement?.contains(e.target) && onCerrar()
    const tecla = (e) => e.key === 'Escape' && onCerrar()
    document.addEventListener('pointerdown', fuera)
    window.addEventListener('keydown', tecla)
    requestAnimationFrame(() => caja.current?.querySelector('[role=menuitem]')?.focus())
    return () => {
      document.removeEventListener('pointerdown', fuera)
      window.removeEventListener('keydown', tecla)
    }
  }, [abierto, onCerrar])

  const ir = (fn) => () => {
    onCerrar()
    fn()
  }

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          ref={caja}
          role="menu"
          aria-label="Cuenta"
          className="absolute bottom-full left-0 right-0 mb-2 rounded-panel border border-linea bg-superficie p-1.5 shadow-composer"
          initial={{ opacity: 0, y: 8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 520, damping: 34 }}
          style={{ transformOrigin: 'bottom center' }}
        >
          <ItemMenu icono={SlidersHorizontal} onClick={ir(() => onConfig('personalizacion'))}>
            Personalización
          </ItemMenu>
          <ItemMenu icono={Settings} onClick={ir(() => onConfig('general'))}>
            Configuración
          </ItemMenu>
          <div className="mx-3 my-1 border-t border-linea" />
          <div className="relative" onMouseEnter={() => setAyuda(true)} onMouseLeave={() => setAyuda(false)}>
            <ItemMenu icono={CircleHelp} flecha onClick={() => setAyuda(true)} aria-haspopup="menu" aria-expanded={ayuda}>
              Ayuda
            </ItemMenu>
            <AnimatePresence>
              {ayuda && (
                <motion.div
                  role="menu"
                  aria-label="Ayuda"
                  className="absolute bottom-0 left-full z-10 ml-2 w-56 rounded-panel border border-linea bg-superficie p-1.5 shadow-composer max-lg:bottom-full max-lg:left-0 max-lg:mb-2 max-lg:ml-0"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -6 }}
                  transition={{ duration: 0.14 }}
                >
                  <ItemMenu icono={LifeBuoy} onClick={ir(() => onAyuda('inicio'))}>
                    Centro de ayuda
                  </ItemMenu>
                  <ItemMenu icono={Bug} onClick={ir(() => onAyuda('reportar'))}>
                    Reportar un error
                  </ItemMenu>
                  <ItemMenu icono={Keyboard} onClick={ir(() => onAyuda('atajos'))}>
                    Atajos de teclado
                  </ItemMenu>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default function BarraLateral({ conversaciones, actualId, nombre, onNueva, onAbrir, onConfig, onAyuda, onCerrar }) {
  const [menu, setMenu] = useState(false)
  const recientes = conversaciones.slice(0, MAX_RECIENTES)

  return (
    <nav aria-label="Barra lateral" className="flex h-full w-[17.5rem] flex-col border-r border-linea bg-fondo px-3 pb-3 pt-5">
      <div className="flex items-center gap-2.5 px-2">
        <Tomo pose="saluda" tamano={34} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="font-display text-[1.0625rem] font-bold tracking-[-0.02em] text-tinta">Tomo</p>
          <p className="text-[0.75rem] text-tinta-3">Reglamentos ESPOL</p>
        </div>
        {onCerrar && (
          <button onClick={onCerrar} aria-label="Cerrar menú" className="boton-icono">
            <PanelLeftClose size={18} />
          </button>
        )}
      </div>

      <motion.button
        whileTap={{ scale: 0.98 }}
        onClick={onNueva}
        className="boton-borde mt-6 w-full justify-start gap-2.5 px-3.5"
      >
        <SquarePen size={18} />
        <span className="flex-1 text-left">Nueva conversación</span>
      </motion.button>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        <Seccion titulo="Biblioteca">
          {REGLAMENTOS.map((r) => (
            <div key={r.id} className={`flex items-center justify-between gap-3 px-3 py-2 text-[0.875rem] ${r.disponible ? 'text-tinta' : 'text-tinta-3'}`}>
              <span className="truncate">{r.nombre}</span>
              {r.disponible ? (
                <span className="font-mono text-[0.6875rem] text-tinta-3">{r.articulos} art.</span>
              ) : (
                <span className="kicker text-[0.625rem]">pronto</span>
              )}
            </div>
          ))}
        </Seccion>

        {recientes.length > 0 && (
          <Seccion titulo="Recientes">
            {recientes.map((c) => (
              <button
                key={c.id}
                onClick={() => onAbrir(c.id)}
                aria-current={c.id === actualId ? 'page' : undefined}
                className={`truncate rounded-chip px-3 py-2 text-left text-[0.875rem] transition-colors ${
                  c.id === actualId ? 'font-medium text-tinta' : 'text-tinta-2 hover:text-tinta'
                }`}
              >
                {c.id === actualId && <span className="mr-2 inline-block h-3.5 w-[3px] translate-y-0.5 rounded-full bg-primario dark:bg-acento" />}
                {c.titulo}
              </button>
            ))}
          </Seccion>
        )}
      </div>

      <div className="relative mt-3 border-t border-linea pt-3">
        <MenuCuenta abierto={menu} onCerrar={() => setMenu(false)} onConfig={onConfig} onAyuda={onAyuda} />
        <button
          onClick={() => setMenu((m) => !m)}
          aria-haspopup="menu"
          aria-expanded={menu}
          className="flex w-full items-center gap-3 rounded-chip px-2 py-2 text-left hover:bg-hilo"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-linea font-display text-[0.8125rem] font-bold text-tinta">
            {iniciales(nombre) || 'T'}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[0.875rem] font-medium text-tinta">{nombre || 'Invitado'}</span>
            <span className="block text-[0.75rem] text-tinta-3">Sin cuenta · en este navegador</span>
          </span>
        </button>
      </div>
    </nav>
  )
}
