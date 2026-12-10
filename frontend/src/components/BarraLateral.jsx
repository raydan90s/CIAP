import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bug, Check, ChevronDown, ChevronRight, CircleHelp, Copy, Download, Ellipsis, Keyboard, LifeBuoy, PanelLeftClose, Pencil, Pin, PinOff, Settings,
  Plus, SlidersHorizontal, SquarePen, Trash2,
} from 'lucide-react'
import Modal from './Modal.jsx'
import SugerirDocumento from './SugerirDocumento.jsx'
import Tomo from './Tomo.jsx'
import { REGLAMENTOS } from '../lib/reglamentos.js'
import { iniciales } from '../lib/formato.js'
import { conversacionComoTexto } from '../lib/historial.js'
import { guardar, leer } from '../lib/almacen.js'

const MAX_RECIENTES = 5 // Miller: pocos elementos, fáciles de recorrer

function Seccion({ titulo, accion, children }) {
  return (
    <div className="mt-7">
      <div className="flex items-center justify-between pl-3 pr-1">
        <p className="kicker">{titulo}</p>
        {accion}
      </div>
      <div className="mt-2 flex flex-col">{children}</div>
    </div>
  )
}

/** Sección que se pliega con un clic en su título (la Biblioteca). Recuerda el estado. */
function SeccionPlegable({ titulo, clave, resumen, accion, children }) {
  const [abierta, setAbierta] = useState(() => !leer(clave, false))
  const alternar = () =>
    setAbierta((a) => {
      guardar(clave, a)
      return !a
    })
  return (
    <div className="mt-7">
      <div className="flex items-center justify-between pr-1">
        <button
          onClick={alternar}
          aria-expanded={abierta}
          className="group flex min-w-0 flex-1 items-center gap-1.5 rounded-lg py-1 pl-3 text-left"
        >
          <span className="kicker group-hover:text-tinta-2">{titulo}</span>
          {!abierta && <span className="font-mono text-[0.6875rem] text-tinta-3">{resumen}</span>}
          <motion.span animate={{ rotate: abierta ? 0 : -90 }} transition={{ duration: 0.18 }} className="text-tinta-3 group-hover:text-tinta-2">
            <ChevronDown size={14} />
          </motion.span>
        </button>
        {accion}
      </div>
      <AnimatePresence initial={false}>
        {abierta && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-2 flex flex-col">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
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
                  className="absolute bottom-full left-0 z-10 mb-2 w-56 rounded-panel border border-linea bg-superficie p-1.5 shadow-composer lg:bottom-0 lg:left-full lg:mb-0 lg:ml-2"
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

/**
 * Menú de una conversación: clic derecho sobre ella (o mantener pulsado en el celular) o el
 * botón "⋯". Va en un portal para que el cajón móvil (que usa transform) no lo recorte.
 */
function MenuConversacion({ estado, onCerrar, onRenombrar, onFijar, onBorrar }) {
  const caja = useRef(null)
  const [pos, setPos] = useState(null)
  const [copiado, setCopiado] = useState(false)
  const c = estado?.conversacion

  useLayoutEffect(() => {
    if (!estado) return
    setCopiado(false)
    const el = caja.current
    const w = el?.offsetWidth || 220
    const h = el?.offsetHeight || 240
    setPos({ x: Math.max(8, Math.min(estado.x, innerWidth - w - 8)), y: Math.max(8, Math.min(estado.y, innerHeight - h - 8)) })
  }, [estado])

  useEffect(() => {
    if (!estado) return
    const fuera = (e) => !caja.current?.contains(e.target) && onCerrar()
    const tecla = (e) => e.key === 'Escape' && onCerrar()
    document.addEventListener('pointerdown', fuera)
    window.addEventListener('keydown', tecla)
    window.addEventListener('resize', onCerrar)
    requestAnimationFrame(() => caja.current?.querySelector('[role=menuitem]')?.focus())
    return () => {
      document.removeEventListener('pointerdown', fuera)
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('resize', onCerrar)
    }
  }, [estado, onCerrar])

  // Flechas arriba/abajo recorren las opciones (patrón de menú accesible).
  const navegar = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = [...caja.current.querySelectorAll('[role=menuitem]')]
    const i = items.indexOf(document.activeElement)
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }

  const copiar = async () => {
    await navigator.clipboard?.writeText(conversacionComoTexto(c))
    setCopiado(true)
    setTimeout(onCerrar, 700)
  }
  const descargar = () => {
    const url = URL.createObjectURL(new Blob([conversacionComoTexto(c)], { type: 'text/plain;charset=utf-8' }))
    const nombre = c.titulo.replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 40) || 'conversacion'
    Object.assign(document.createElement('a'), { href: url, download: `Tomo - ${nombre}.txt` }).click()
    URL.revokeObjectURL(url)
    onCerrar()
  }

  return createPortal(
    <AnimatePresence>
      {estado && (
        <motion.div
          ref={caja}
          role="menu"
          aria-label={`Opciones de «${c.titulo}»`}
          onKeyDown={navegar}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed z-[60] w-56 rounded-panel border border-linea bg-superficie p-1.5 shadow-composer"
          style={{ left: pos?.x ?? estado.x, top: pos?.y ?? estado.y, visibility: pos ? 'visible' : 'hidden' }}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.12 }}
        >
          <ItemMenu icono={Pencil} onClick={() => { onCerrar(); onRenombrar(c.id) }}>
            Cambiar nombre
          </ItemMenu>
          <ItemMenu icono={c.fijada ? PinOff : Pin} onClick={() => { onCerrar(); onFijar(c.id, !c.fijada) }}>
            {c.fijada ? 'Desfijar' : 'Fijar arriba'}
          </ItemMenu>
          <ItemMenu icono={copiado ? Check : Copy} onClick={copiar}>
            {copiado ? 'Copiada' : 'Copiar como texto'}
          </ItemMenu>
          <ItemMenu icono={Download} onClick={descargar}>
            Descargar (.txt)
          </ItemMenu>
          <div className="mx-3 my-1 border-t border-linea" />
          <button
            role="menuitem"
            onClick={() => {
              onCerrar()
              onBorrar(c)
            }}
            className="flex w-full items-center gap-3 rounded-chip px-3 py-2.5 text-left text-[0.875rem] font-medium text-peligro hover:bg-peligro/5 focus-visible:bg-peligro/5"
          >
            <Trash2 size={18} className="shrink-0" />
            <span className="flex-1">Eliminar</span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

function ItemConversacion({ c, actual, editando, menuAbierto, onAbrir, onMenu, onGuardarNombre, onCancelar }) {
  const [texto, setTexto] = useState(c.titulo)
  const campo = useRef(null)
  useEffect(() => {
    if (!editando) return
    setTexto(c.titulo)
    requestAnimationFrame(() => campo.current?.select())
  }, [editando, c.titulo])

  if (editando) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onGuardarNombre(texto)
        }}
        className="px-1 py-0.5"
      >
        <input
          ref={campo}
          value={texto}
          maxLength={60}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={() => onGuardarNombre(texto)}
          onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onCancelar())}
          aria-label="Nuevo nombre de la conversación"
          className="w-full rounded-chip border border-tinta-3/50 bg-superficie px-2.5 py-1.5 text-[0.875rem] text-tinta"
        />
      </form>
    )
  }

  const abrirMenu = (e, desdeBoton) => {
    e.preventDefault()
    e.stopPropagation()
    if (desdeBoton) {
      const r = e.currentTarget.getBoundingClientRect()
      onMenu(c, r.left, r.bottom + 4)
    } else onMenu(c, e.clientX, e.clientY)
  }

  return (
    <div
      onContextMenu={(e) => abrirMenu(e, false)}
      className={`group relative flex items-center rounded-chip transition-colors ${menuAbierto ? 'bg-hilo' : 'hover:bg-hilo'}`}
    >
      <button
        onClick={() => onAbrir(c.id)}
        aria-current={actual ? 'page' : undefined}
        className={`flex min-w-0 flex-1 items-center py-2 pl-3 pr-1 text-left text-[0.875rem] ${actual ? 'font-medium text-tinta' : 'text-tinta-2 group-hover:text-tinta'}`}
      >
        {actual && <span className="mr-2 inline-block h-3.5 w-[3px] shrink-0 rounded-full bg-primario dark:bg-acento" />}
        <span className="truncate">{c.titulo}</span>
      </button>
      <button
        onClick={(e) => abrirMenu(e, true)}
        aria-label={`Opciones de «${c.titulo}»`}
        aria-haspopup="menu"
        aria-expanded={menuAbierto}
        className={`mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-tinta-3 hover:text-tinta focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0 ${menuAbierto ? '![opacity:1]' : ''}`}
      >
        <Ellipsis size={16} />
      </button>
    </div>
  )
}

export default function BarraLateral({ conversaciones, actualId, nombre, onNueva, onAbrir, onRenombrar, onFijar, onBorrar, onConfig, onAyuda, onCerrar }) {
  const [menu, setMenu] = useState(false)
  const [menuChat, setMenuChat] = useState(null) // { conversacion, x, y }
  const [editando, setEditando] = useState(null)
  const fijadas = conversaciones.filter((c) => c.fijada)
  const recientes = conversaciones.filter((c) => !c.fijada).slice(0, MAX_RECIENTES)
  const cerrarMenuChat = useCallback(() => setMenuChat(null), [])
  const [aBorrar, setABorrar] = useState(null)
  const [sugerir, setSugerir] = useState(false)
  const cerrarBorrar = useCallback(() => setABorrar(null), [])

  const item = (c) => (
    <ItemConversacion
      key={c.id}
      c={c}
      actual={c.id === actualId}
      editando={editando === c.id}
      menuAbierto={menuChat?.conversacion.id === c.id}
      onAbrir={onAbrir}
      onMenu={(conversacion, x, y) => setMenuChat({ conversacion, x, y })}
      onGuardarNombre={(t) => {
        if (t.trim() && t.trim() !== c.titulo) onRenombrar(c.id, t)
        setEditando(null)
      }}
      onCancelar={() => setEditando(null)}
    />
  )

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
        <SeccionPlegable
          titulo="Biblioteca"
          clave="tomo:biblioteca-plegada:v1"
          resumen={REGLAMENTOS.filter((r) => r.disponible).length}
          accion={
            <button onClick={() => setSugerir(true)} aria-label="Sugerir un documento" title="Sugerir un documento" className="boton-icono size-7">
              <Plus size={16} />
            </button>
          }
        >
          {REGLAMENTOS.map((r) => (
            <div key={r.id} className={`flex items-center justify-between gap-3 px-3 py-2 text-[0.875rem] ${r.disponible ? 'text-tinta' : 'text-tinta-3'}`}>
              <span className="truncate">{r.nombre}</span>
              {r.disponible ? (
                <span className="shrink-0 whitespace-nowrap font-mono text-[0.6875rem] text-tinta-3">{r.articulos} art.</span>
              ) : (
                <span className="kicker text-[0.625rem]">pronto</span>
              )}
            </div>
          ))}
        </SeccionPlegable>

        {fijadas.length > 0 && <Seccion titulo="Fijadas">{fijadas.map(item)}</Seccion>}
        {recientes.length > 0 && <Seccion titulo="Recientes">{recientes.map(item)}</Seccion>}
      </div>
      <MenuConversacion estado={menuChat} onCerrar={cerrarMenuChat} onRenombrar={setEditando} onFijar={onFijar} onBorrar={setABorrar} />
      <SugerirDocumento abierto={sugerir} onCerrar={() => setSugerir(false)} />
      <Modal abierto={Boolean(aBorrar)} onCerrar={cerrarBorrar} etiqueta="Eliminar conversación" className="max-w-[26rem] p-6">
        <p className="font-display text-[1.25rem] font-bold tracking-[-0.02em] text-tinta">¿Eliminar la conversación?</p>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-tinta-2">
          Se borrará <span className="font-medium text-tinta">«{aBorrar?.titulo}»</span> de este navegador. No se puede deshacer.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={cerrarBorrar} className="boton-borde">
            Cancelar
          </button>
          <button
            onClick={() => {
              onBorrar(aBorrar.id)
              setABorrar(null)
            }}
            className="inline-flex items-center gap-2 rounded-chip bg-peligro px-3.5 py-2.5 text-[0.8125rem] font-semibold text-white transition-opacity hover:opacity-90"
          >
            <Trash2 size={16} /> Eliminar
          </button>
        </div>
      </Modal>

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
