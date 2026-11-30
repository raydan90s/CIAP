import { FileSearch, Quote, ShieldCheck } from 'lucide-react'

const SUGERENCIAS = [
  '¿Qué pasa si repruebo una materia por tercera vez?',
  '¿Con qué porcentaje de faltas se reprueba una materia?',
  '¿Qué necesito para matricularme en la materia integradora?',
  '¿En cuántos días deben emitir mi título?',
]

const PROMESAS = [
  { icono: FileSearch, titulo: 'Busca antes de responder', texto: 'Lee los reglamentos oficiales en lugar de responder de memoria.' },
  { icono: Quote, titulo: 'Cita cada dato', texto: 'Documento, artículo y página, con el texto original al lado.' },
  { icono: ShieldCheck, titulo: 'No inventa', texto: 'Si no está en los reglamentos, te lo dice.' },
]

export default function Bienvenida({ onElegir }) {
  return (
    <div className="flex animate-aparecer flex-col items-center pt-6 text-center sm:pt-12">
      <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">¿Qué quieres saber de los reglamentos?</h2>
      <p className="mt-2 max-w-md text-slate-500 dark:text-slate-400">
        Pregunta en lenguaje normal. Cada respuesta viene con sus fuentes para que puedas verificarla.
      </p>

      <div className="mt-8 grid w-full gap-2 sm:grid-cols-2">
        {SUGERENCIAS.map((s) => (
          <button
            key={s}
            onClick={() => onElegir(s)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm shadow-sm transition hover:-translate-y-0.5 hover:border-marca-300 hover:shadow dark:border-slate-800 dark:bg-slate-900 dark:hover:border-marca-500/50"
          >
            {s}
          </button>
        ))}
      </div>

      <div className="mt-10 grid w-full gap-4 text-left sm:grid-cols-3">
        {PROMESAS.map(({ icono: Icono, titulo, texto }) => (
          <div key={titulo} className="flex gap-3 sm:flex-col sm:gap-2">
            <Icono size={20} className="shrink-0 text-marca-600 dark:text-marca-400" />
            <div>
              <p className="text-sm font-medium">{titulo}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{texto}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
