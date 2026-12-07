import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

/**
 * Ventana sobre la app. Escape y clic fuera cierran; el foco entra al abrir y vuelve al
 * elemento que la abrió al cerrar.
 */
export default function Modal({ abierto, onCerrar, etiqueta, className = '', children }) {
  const caja = useRef(null)
  // onCerrar en una ref: si el padre pasa una función nueva en cada render, el efecto no se
  // repite (si se repitiera, el foco saltaría al primer control mientras escribes).
  const cerrarRef = useRef(onCerrar)
  cerrarRef.current = onCerrar
  useEffect(() => {
    if (!abierto) return
    const anterior = document.activeElement
    const tecla = (e) => e.key === 'Escape' && cerrarRef.current()
    window.addEventListener('keydown', tecla)
    requestAnimationFrame(() => caja.current?.querySelector('button, input, select, textarea')?.focus())
    return () => {
      window.removeEventListener('keydown', tecla)
      anterior?.focus?.()
    }
  }, [abierto])

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div className="absolute inset-0 bg-[#111C33]/35 backdrop-blur-[2px]" onClick={onCerrar} />
          <motion.div
            ref={caja}
            role="dialog"
            aria-modal="true"
            aria-label={etiqueta}
            className={`relative max-h-full w-full overflow-hidden rounded-marco bg-superficie shadow-composer ${className}`}
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
