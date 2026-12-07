import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import Tomo from './Tomo.jsx'
import { SUGERENCIAS } from '../lib/reglamentos.js'

const lista = { animate: { transition: { staggerChildren: 0.06, delayChildren: 0.25 } } }
const item = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 380, damping: 30 } },
}

export default function Bienvenida({ nombre, onElegir }) {
  const saludo = nombre ? `Hola, ${nombre.split(' ')[0]}` : 'Hola, politécnico'
  return (
    <div className="flex flex-col items-center pt-6 text-center sm:pt-12">
      <Tomo pose="saluda" tamano={148} gesto="flotar" entrada />
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, duration: 0.35 }}>
        <p className="kicker mt-5">{saludo}</p>
        <h1 className="mt-3 font-display text-[2rem] font-bold leading-[1.12] tracking-[-0.03em] text-tinta sm:text-[2.5rem]">
          Pregúntame lo que dice
          <br />
          el reglamento.
        </h1>
        <p className="mx-auto mt-3.5 max-w-[32.5rem] text-[1rem] leading-relaxed text-tinta-2">
          Te respondo con el artículo y la página exacta. Si no está en los documentos oficiales, te lo digo sin inventar.
        </p>
      </motion.div>
      <motion.ul variants={lista} initial="initial" animate="animate" className="mt-9 grid w-full max-w-[45rem] gap-3 text-left sm:grid-cols-2 sm:gap-4">
        {SUGERENCIAS.map((s) => (
          <motion.li key={s.pregunta} variants={item}>
            <motion.button
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onElegir(s.pregunta)}
              className="flex h-full w-full flex-col gap-2.5 rounded-panel border border-linea bg-superficie px-[18px] py-4 text-left transition-colors hover:border-tinta-3/40"
            >
              <span className="kicker">{s.reglamento}</span>
              <span className="flex w-full items-end gap-3">
                <span className="flex-1 text-[0.9375rem] font-medium leading-snug text-tinta">{s.pregunta}</span>
                <ArrowRight size={18} className="mb-0.5 shrink-0 text-tinta-3" />
              </span>
            </motion.button>
          </motion.li>
        ))}
      </motion.ul>
    </div>
  )
}
