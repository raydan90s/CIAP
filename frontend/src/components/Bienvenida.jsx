import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import Tomo from './Tomo.jsx'
import { SUGERENCIAS } from '../lib/reglamentos.js'

const lista = { animate: { transition: { staggerChildren: 0.06, delayChildren: 0.25 } } }
const item = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 380, damping: 30 } },
}

/**
 * Debe caber entera en la pantalla, sin scroll: en pantallas bajas Tomo, los espacios y el
 * título se reducen (breakpoints "bajo" y "muy-bajo" de tailwind.config.js). En el celular se
 * muestran 2 sugerencias en vez de 4.
 */
export default function Bienvenida({ nombre, onElegir }) {
  const saludo = nombre ? `Hola, ${nombre.split(' ')[0]}` : 'Hola, politécnico'
  return (
    <div className="flex flex-col items-center text-center">
      <div className="size-28 sm:size-[136px] bajo:size-24 medio:size-16 muy-bajo:size-14">
        <Tomo pose="saluda" tamano="100%" gesto="flotar" entrada />
      </div>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, duration: 0.35 }}>
        <p className="kicker mt-4 bajo:mt-3 muy-bajo:mt-2">{saludo}</p>
        <h1 className="mt-2.5 font-display text-[1.875rem] font-bold leading-[1.1] tracking-[-0.03em] text-tinta sm:text-[2.5rem] bajo:sm:text-[2.125rem] muy-bajo:mt-1.5 muy-bajo:sm:text-[1.75rem]">
          Pregúntame lo que dice
          <br />
          el reglamento.
        </h1>
        <p className="mx-auto mt-3 max-w-[32.5rem] text-[0.9375rem] leading-relaxed text-tinta-2 sm:text-[1rem] muy-bajo:hidden movil-bajo:hidden">
          Te respondo con el artículo y la página exacta. Si no está en los documentos oficiales, te lo digo sin inventar.
        </p>
      </motion.div>
      <motion.ul
        variants={lista}
        initial="initial"
        animate="animate"
        className="mt-7 grid w-full max-w-[40rem] gap-2.5 text-left sm:grid-cols-2 bajo:mt-5 muy-bajo:mt-3 muy-bajo:gap-2"
      >
        {SUGERENCIAS.map((s, i) => (
          <motion.li key={s.pregunta} variants={item} className={i >= 2 ? 'hidden sm:block' : ''}>
            <motion.button
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onElegir(s.pregunta)}
              className="flex h-full w-full flex-col gap-1.5 rounded-[16px] border border-linea bg-superficie px-4 py-3 text-left transition-colors hover:border-tinta-3/40 muy-bajo:gap-1 muy-bajo:py-2.5"
            >
              <span className="kicker text-[0.625rem]">{s.reglamento}</span>
              <span className="flex w-full items-end gap-3">
                <span className="flex-1 text-[0.875rem] font-medium leading-snug text-tinta">{s.pregunta}</span>
                <ArrowRight size={16} className="mb-0.5 shrink-0 text-tinta-3" />
              </span>
            </motion.button>
          </motion.li>
        ))}
      </motion.ul>
    </div>
  )
}
