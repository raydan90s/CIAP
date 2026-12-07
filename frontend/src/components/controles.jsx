import { useId } from 'react'
import { motion } from 'framer-motion'
import { ChevronsUpDown } from 'lucide-react'

const resorte = { type: 'spring', stiffness: 500, damping: 34 }

export function Interruptor({ activo, onCambio, etiqueta }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={() => onCambio(!activo)}
      className={`flex h-6 w-10 shrink-0 items-center rounded-full p-[3px] transition-colors ${activo ? 'justify-end bg-primario' : 'justify-start bg-linea'}`}
    >
      <motion.span layout transition={resorte} className="size-[18px] rounded-full bg-superficie shadow-sm" />
    </button>
  )
}

/** Opciones excluyentes. El contorno de la activa se desliza (layoutId) en vez de saltar. */
export function Segmentado({ opciones, valor, onCambio, etiqueta }) {
  const id = useId()
  return (
    <div role="radiogroup" aria-label={etiqueta} className="flex shrink-0 rounded-chip border border-linea p-[3px]">
      {opciones.map(([v, texto]) => {
        const activo = v === valor
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onCambio(v)}
            className={`relative rounded-[9px] px-3.5 py-1.5 text-[0.8125rem] transition-colors ${activo ? 'font-medium text-acento' : 'text-tinta-2 hover:text-tinta'}`}
          >
            {activo && <motion.span layoutId={`seg-${id}`} transition={resorte} className="absolute inset-0 rounded-[9px] border-[1.5px] border-acento" />}
            <span className="relative">{texto}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Selector({ valor, opciones, onCambio, etiqueta, vacio = 'Elegir…' }) {
  return (
    <label className="relative flex shrink-0 items-center">
      <span className="sr-only">{etiqueta}</span>
      <select
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        className="appearance-none rounded-chip border border-linea bg-superficie py-2 pl-3.5 pr-9 text-[0.8125rem] font-medium text-tinta"
      >
        <option value="">{vacio}</option>
        {opciones.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <ChevronsUpDown size={16} className="pointer-events-none absolute right-3 text-tinta-3" />
    </label>
  )
}

export function Campo({ valor, onCambio, etiqueta, placeholder, maximo = 40 }) {
  return (
    <input
      value={valor}
      maxLength={maximo}
      onChange={(e) => onCambio(e.target.value)}
      aria-label={etiqueta}
      placeholder={placeholder}
      className="w-56 shrink-0 rounded-chip border border-linea bg-superficie px-3.5 py-2 text-[0.8125rem] font-medium text-tinta placeholder:font-normal placeholder:text-tinta-3"
    />
  )
}

/** Fila de ajuste: etiqueta + descripción a la izquierda, control a la derecha, divisor abajo. */
export function Ajuste({ titulo, descripcion, insignia, children }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-linea py-4">
      <div className="min-w-[12rem] flex-1">
        <div className="flex items-center gap-2">
          <p className="text-[0.9375rem] font-medium text-tinta">{titulo}</p>
          {insignia && <span className="kicker rounded-lg border border-linea px-1.5 py-px text-tinta-2">{insignia}</span>}
        </div>
        {descripcion && <p className="mt-0.5 text-[0.8125rem] text-tinta-3">{descripcion}</p>}
      </div>
      {children}
    </div>
  )
}
