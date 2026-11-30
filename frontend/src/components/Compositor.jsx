import { useRef, useState } from 'react'
import { ArrowUp } from 'lucide-react'

const MAX = 1000

export default function Compositor({ onEnviar, ocupado }) {
  const [texto, setTexto] = useState('')
  const ref = useRef(null)

  const ajustarAlto = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }

  const enviar = (e) => {
    e?.preventDefault()
    if (!texto.trim() || ocupado) return
    onEnviar(texto)
    setTexto('')
    requestAnimationFrame(ajustarAlto)
  }

  return (
    <form onSubmit={enviar} className="border-t border-slate-200 bg-white/80 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
      <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-300 bg-white px-3 py-2 shadow-sm focus-within:border-marca-400 focus-within:ring-2 focus-within:ring-marca-100 dark:border-slate-700 dark:bg-slate-950 dark:focus-within:ring-marca-500/20">
        <textarea
          ref={ref}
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
          placeholder="Escribe tu pregunta sobre los reglamentos…"
          aria-label="Pregunta"
          className="max-h-40 flex-1 resize-none bg-transparent py-1.5 text-[0.95rem] outline-none placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={!texto.trim() || ocupado}
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-marca-600 text-white transition hover:bg-marca-700 disabled:bg-slate-300 dark:disabled:bg-slate-700"
          aria-label="Enviar"
        >
          <ArrowUp size={18} />
        </button>
      </div>
      <p className="mx-auto mt-1.5 flex max-w-3xl justify-between text-[0.7rem] text-slate-400">
        <span>Enter para enviar · Shift + Enter para salto de línea</span>
        {texto.length > MAX * 0.8 && <span>{texto.length}/{MAX}</span>}
      </p>
    </form>
  )
}
