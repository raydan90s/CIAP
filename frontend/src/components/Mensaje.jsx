import { AlertTriangle, Bot, RefreshCw, SearchX, ThumbsDown, ThumbsUp } from 'lucide-react'
import { etiquetaCita } from '../lib/formato.js'

function Marca({ n, activa, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`mx-0.5 inline-grid h-[1.15rem] min-w-[1.15rem] -translate-y-0.5 place-items-center rounded-md px-1 align-middle text-[0.68rem] font-semibold transition ${
        activa
          ? 'bg-marca-600 text-white'
          : 'bg-marca-100 text-marca-700 hover:bg-marca-200 dark:bg-marca-500/20 dark:text-marca-200 dark:hover:bg-marca-500/30'
      }`}
      aria-label={`Ver fuente ${n}`}
    >
      {n}
    </button>
  )
}

function Cuerpo({ mensaje, fuenteActiva, onFuente }) {
  const segmentos = mensaje.segmentos?.length ? mensaje.segmentos : [{ texto: mensaje.respuesta, fuentes: [] }]
  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {segmentos.map((s, i) => (
        <span key={i}>
          {s.texto}
          {s.fuentes.map((n) => (
            <Marca key={n} n={n} activa={fuenteActiva === n} onClick={() => onFuente(n)} />
          ))}
        </span>
      ))}
    </p>
  )
}

export default function Mensaje({ mensaje: m, activo, fuenteActiva, onFuente, onOpinion, onReintentar }) {
  if (m.rol === 'usuario') {
    return (
      <div className="flex animate-aparecer justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-marca-600 px-4 py-2.5 text-white shadow-sm">
          {m.texto}
        </div>
      </div>
    )
  }

  return (
    <div className="flex animate-aparecer gap-3">
      <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-white text-marca-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
        <Bot size={16} />
      </div>
      <div className="min-w-0 flex-1">
        {m.estado === 'cargando' && (
          <div className="flex items-center gap-2 py-2 text-sm text-slate-500 dark:text-slate-400">
            <span className="flex gap-1">
              {[0, 150, 300].map((d) => (
                <span key={d} className="size-1.5 animate-bounce rounded-full bg-marca-500" style={{ animationDelay: `${d}ms` }} />
              ))}
            </span>
            Buscando en los reglamentos…
          </div>
        )}

        {m.estado === 'error' && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            <AlertTriangle size={16} />
            <span className="flex-1">{m.error}</span>
            <button onClick={onReintentar} className="flex items-center gap-1 font-medium underline-offset-2 hover:underline">
              <RefreshCw size={14} /> Reintentar
            </button>
          </div>
        )}

        {m.estado === 'listo' && (
          <div
            className={`rounded-2xl rounded-tl-md border px-4 py-3 shadow-sm transition ${
              m.sinInformacion
                ? 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10'
                : `bg-white dark:bg-slate-900 ${activo ? 'border-marca-300 dark:border-marca-500/50' : 'border-slate-200 dark:border-slate-800'}`
            }`}
          >
            {m.sinInformacion ? (
              <div className="flex gap-2.5 text-amber-900 dark:text-amber-200">
                <SearchX size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium">{m.respuesta}</p>
                  <p className="mt-1 text-sm opacity-80">Prefiero decirlo a inventar una respuesta. Prueba a reformular la pregunta.</p>
                </div>
              </div>
            ) : (
              <Cuerpo mensaje={m} fuenteActiva={fuenteActiva} onFuente={onFuente} />
            )}

            {m.citas?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                {m.citas.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => onFuente(c.id)}
                    className={`rounded-lg border px-2 py-1 text-xs transition ${
                      fuenteActiva === c.id
                        ? 'border-marca-400 bg-marca-50 text-marca-800 dark:border-marca-500 dark:bg-marca-500/15 dark:text-marca-100'
                        : 'border-slate-200 text-slate-600 hover:border-marca-300 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="font-semibold">[{c.id}]</span> {c.titulo} · {etiquetaCita(c)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {m.estado === 'listo' && (
          <div className="mt-1.5 flex items-center gap-1 text-slate-400">
            {m.opinion === undefined ? (
              <>
                <span className="mr-1 text-xs">¿Te sirvió?</span>
                <button onClick={() => onOpinion(true)} className="rounded p-1 hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800" aria-label="Útil">
                  <ThumbsUp size={14} />
                </button>
                <button onClick={() => onOpinion(false)} className="rounded p-1 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800" aria-label="No útil">
                  <ThumbsDown size={14} />
                </button>
              </>
            ) : (
              <span className="text-xs">¡Gracias por tu opinión!</span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
