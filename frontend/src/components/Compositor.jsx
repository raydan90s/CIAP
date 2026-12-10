import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, Mic, Phone } from 'lucide-react'
import { REGLAMENTOS } from '../lib/reglamentos.js'
import { dictar, puedeDictar } from '../lib/voz.js'
import { puedeLlamar } from '../lib/llamada.js'

const MAX = 1000

/**
 * La única acción primaria de la pantalla (Hick): enviar, en negro. Enviar mide 48 px y el
 * micrófono 44 px (Fitts). En el celular quedan bajo el pulgar.
 */
const Compositor = forwardRef(function Compositor({ onEnviar, onLlamar, ocupado, placeholder, pista = true }, ref) {
  const [texto, setTexto] = useState('')
  const [escuchando, setEscuchando] = useState(false)
  const area = useRef(null)
  const detener = useRef(null)

  useImperativeHandle(ref, () => ({ enfocar: () => area.current?.focus() }))

  const ajustarAlto = () => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 176)}px`
  }

  const enviar = (e) => {
    e?.preventDefault()
    if (!texto.trim() || ocupado) return
    detener.current?.()
    onEnviar(texto)
    setTexto('')
    requestAnimationFrame(ajustarAlto)
  }

  const alternarVoz = () => {
    if (escuchando) return detener.current?.()
    const previo = texto ? `${texto.trim()} ` : ''
    setEscuchando(true)
    detener.current = dictar({
      alTexto: (t) => {
        setTexto((previo + t).slice(0, MAX))
        requestAnimationFrame(ajustarAlto)
      },
      alTerminar: () => {
        setEscuchando(false)
        area.current?.focus()
      },
      alError: () => setEscuchando(false),
    })
  }

  const puedeEnviar = texto.trim() && !ocupado
  return (
    <form onSubmit={enviar} className="w-full">
      <div className="flex items-end gap-2 rounded-marco border border-linea bg-superficie py-2 pl-5 pr-2 shadow-composer transition-colors focus-within:border-tinta-3/50">
        <textarea
          ref={area}
          rows={1}
          value={texto}
          maxLength={MAX}
          onChange={(e) => {
            setTexto(e.target.value)
            ajustarAlto()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) enviar(e)
          }}
          placeholder={escuchando ? 'Te escucho…' : placeholder}
          aria-label="Pregunta"
          className="max-h-44 min-h-12 flex-1 resize-none bg-transparent py-3 text-[1rem] leading-6 text-tinta outline-none placeholder:text-tinta-3 focus-visible:ring-0 focus-visible:ring-offset-0"
        />
        {puedeDictar && (
          <button
            type="button"
            onClick={alternarVoz}
            aria-label={escuchando ? 'Dejar de escuchar' : 'Dictar pregunta'}
            aria-pressed={escuchando}
            className={`relative grid size-11 shrink-0 place-items-center rounded-full transition-colors ${escuchando ? 'text-acento' : 'text-tinta-2 hover:bg-hilo hover:text-tinta'}`}
          >
            <AnimatePresence>
              {escuchando && (
                <motion.span
                  className="absolute inset-0 rounded-full border-[1.5px] border-acento"
                  initial={{ scale: 0.8, opacity: 0.8 }}
                  animate={{ scale: 1.25, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: 'easeOut' }}
                />
              )}
            </AnimatePresence>
            <Mic size={20} />
          </button>
        )}
        {puedeLlamar && onLlamar && !texto.trim() && (
          <button
            type="button"
            onClick={() => {
              detener.current?.()
              onLlamar()
            }}
            disabled={ocupado}
            aria-label="Llamar a Tomo"
            title="Llamar a Tomo: pregunta hablando"
            className="grid size-11 shrink-0 place-items-center rounded-full text-tinta-2 transition-colors hover:bg-hilo hover:text-tinta disabled:opacity-40"
          >
            <Phone size={19} />
          </button>
        )}
        <motion.button
          type="submit"
          disabled={!puedeEnviar}
          whileTap={puedeEnviar ? { scale: 0.9 } : undefined}
          aria-label="Enviar"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-primario text-primario-texto transition-colors hover:bg-primario-hover disabled:cursor-not-allowed disabled:bg-linea disabled:text-tinta-3"
        >
          <ArrowUp size={20} />
        </motion.button>
      </div>
      {pista && (
        <p className="mt-2.5 text-center text-[0.8125rem] text-tinta-3">
          {REGLAMENTOS.map((r, i) => (
            <span key={r.id} title={r.disponible ? undefined : 'Pronto'} className={r.disponible ? '' : 'opacity-50'}>
              {i > 0 && <span className="mx-2">·</span>}
              {r.corto}
            </span>
          ))}
        </p>
      )}
    </form>
  )
})

export default Compositor
