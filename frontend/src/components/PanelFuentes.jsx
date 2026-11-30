import { useEffect, useRef } from 'react'
import { ExternalLink, FileText, Library, X } from 'lucide-react'
import { etiquetaCita, urlDocumento } from '../lib/formato.js'

function Tarjeta({ cita, activa, onElegir, onVerPdf }) {
  const ref = useRef(null)
  useEffect(() => {
    if (activa) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [activa])

  return (
    <article
      ref={ref}
      onClick={onElegir}
      className={`cursor-pointer rounded-xl border bg-white p-3 transition dark:bg-slate-900 ${
        activa ? 'border-marca-400 ring-2 ring-marca-100 dark:border-marca-500 dark:ring-marca-500/20' : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
      }`}
    >
      <header className="flex items-start gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-marca-100 text-xs font-semibold text-marca-700 dark:bg-marca-500/20 dark:text-marca-200">
          {cita.id}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{cita.titulo}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{etiquetaCita(cita)}</p>
        </div>
      </header>
      <blockquote className={`mt-2 border-l-2 border-marca-200 pl-3 text-[0.8rem] leading-relaxed text-slate-600 dark:border-marca-500/40 dark:text-slate-300 ${activa ? '' : 'line-clamp-4'}`}>
        {cita.texto}
      </blockquote>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onVerPdf()
        }}
        className="mt-2 flex items-center gap-1 text-xs font-medium text-marca-700 hover:underline dark:text-marca-300"
      >
        <FileText size={13} /> Ver en el PDF
      </button>
    </article>
  )
}

export default function PanelFuentes({ mensaje, fuenteId, vista, abiertoMovil, onCerrarMovil, onElegir, onVista }) {
  const citas = mensaje?.citas || []
  const citaPdf = citas.find((c) => c.id === fuenteId) || citas[0]

  const contenido = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        {[
          ['fuentes', 'Fuentes', Library],
          ['documento', 'Documento', FileText],
        ].map(([id, nombre, Icono]) => (
          <button
            key={id}
            onClick={() => onVista(id)}
            disabled={id === 'documento' && !citaPdf}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition disabled:opacity-40 ${
              vista === id ? 'bg-slate-100 font-medium dark:bg-slate-800' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Icono size={15} /> {nombre}
            {id === 'fuentes' && citas.length > 0 && <span className="text-xs text-slate-400">{citas.length}</span>}
          </button>
        ))}
        <button onClick={onCerrarMovil} className="ml-auto rounded-lg p-1.5 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800" aria-label="Cerrar">
          <X size={18} />
        </button>
      </div>

      {vista === 'documento' && citaPdf ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-500">
            <span className="truncate">
              [{citaPdf.id}] {citaPdf.titulo} · {etiquetaCita(citaPdf)}
            </span>
            <a href={urlDocumento(citaPdf)} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 font-medium text-marca-700 hover:underline dark:text-marca-300">
              Abrir <ExternalLink size={12} />
            </a>
          </div>
          {/* key: obliga a recargar el visor al cambiar de página (#page no siempre se aplica en caliente) */}
          <iframe key={urlDocumento(citaPdf)} src={urlDocumento(citaPdf)} title="Documento citado" className="min-h-0 flex-1 border-0 bg-slate-100 dark:bg-slate-900" />
        </div>
      ) : (
        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {citas.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center text-sm text-slate-400">
              <Library size={28} className="mb-2 opacity-60" />
              {mensaje?.sinInformacion
                ? 'Esta respuesta no tiene fuentes: el tema no aparece en los reglamentos.'
                : 'Aquí aparecerán los fragmentos del reglamento que respaldan cada respuesta.'}
            </div>
          ) : (
            citas.map((c) => (
              <Tarjeta key={c.id} cita={c} activa={c.id === fuenteId} onElegir={() => onElegir(c.id, 'fuentes')} onVerPdf={() => onElegir(c.id, 'documento')} />
            ))
          )}
        </div>
      )}
    </div>
  )

  return (
    <>
      <aside className="hidden w-[24rem] shrink-0 border-l border-slate-200 bg-slate-50 lg:block xl:w-[28rem] dark:border-slate-800 dark:bg-slate-950">{contenido}</aside>
      {abiertoMovil && (
        <div className="fixed inset-0 z-20 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={onCerrarMovil} />
          <div className="absolute inset-x-0 bottom-0 h-[80dvh] animate-aparecer overflow-hidden rounded-t-2xl bg-slate-50 shadow-xl dark:bg-slate-950">{contenido}</div>
        </div>
      )}
    </>
  )
}
