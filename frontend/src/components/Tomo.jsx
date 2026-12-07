import { motion, useReducedMotion } from 'framer-motion'
import saluda from '../assets/tomo-saluda.svg'
import lee from '../assets/tomo-lee.svg'
import busca from '../assets/tomo-busca.svg'

const POSES = { saluda, lee, busca }

// Movimiento por estado, como Doxi: cada pose tiene su gesto y nunca distrae.
//   flotar → bienvenida: sube y baja despacio
//   leer   → mientras busca: se mece como quien pasa páginas
//   dudar  → sin información: inclina la cabeza una vez
const GESTOS = {
  flotar: { animate: { y: [0, -6, 0] }, transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' } },
  leer: { animate: { rotate: [-3, 3, -3] }, transition: { duration: 1.6, repeat: Infinity, ease: 'easeInOut' } },
  dudar: { animate: { rotate: [0, -6, 0] }, transition: { duration: 0.9, delay: 0.3, ease: 'easeInOut' } },
}

export default function Tomo({ pose = 'saluda', tamano = 40, gesto = null, entrada = false, className = '' }) {
  const reducir = useReducedMotion()
  const g = !reducir && gesto ? GESTOS[gesto] : null
  return (
    <motion.img
      src={POSES[pose]}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={tamano}
      height={tamano}
      style={{ width: tamano, height: tamano, transformOrigin: '50% 85%' }}
      className={`tomo shrink-0 select-none ${className}`}
      initial={entrada ? { opacity: 0, scale: 0.85, y: 10 } : false}
      animate={{ opacity: 1, scale: 1, ...(g?.animate || { y: 0 }) }}
      transition={{ opacity: { duration: 0.25 }, scale: { type: 'spring', stiffness: 260, damping: 18 }, ...(g ? { y: g.transition, rotate: g.transition } : {}) }}
    />
  )
}
