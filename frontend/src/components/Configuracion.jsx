import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Download, Plus, Trash2, X } from 'lucide-react'
import Modal from './Modal.jsx'
import { Ajuste, Campo, Interruptor, Segmentado, Selector } from './controles.jsx'
import { MAX_RECUERDOS, usePreferencias } from '../lib/preferencias.jsx'
import { resumenUso } from '../lib/uso.js'
import { leerConversaciones } from '../lib/historial.js'
import { borrarTodo, leer } from '../lib/almacen.js'
import { puedeLeer } from '../lib/voz.js'

export const PESTANAS = [
  ['general', 'General'],
  ['personalizacion', 'Personalización'],
  ['memoria', 'Memoria'],
  ['uso', 'Uso'],
  ['datos', 'Datos y privacidad'],
]

const CARRERAS = [
  'Administración de Empresas', 'Arquitectura', 'Biología', 'Ciencia de Datos', 'Computación', 'Diseño Gráfico',
  'Economía', 'Electricidad', 'Electrónica y Automatización', 'Estadística', 'Física', 'Ingeniería Civil',
  'Ingeniería Industrial', 'Ingeniería Química', 'Logística y Transporte', 'Mecánica', 'Minas', 'Nutrición',
  'Oceanografía', 'Petróleos', 'Telemática', 'Turismo', 'Otra',
]
const NIVELES = ['Nivelación', 'Primer año', 'Segundo año', 'Tercer año', 'Cuarto año en adelante', 'Materia integradora']

function General() {
  const { prefs, cambiar } = usePreferencias()
  return (
    <>
      <Ajuste titulo="Apariencia" descripcion="«Sistema» sigue el modo de tu dispositivo.">
        <Segmentado etiqueta="Apariencia" valor={prefs.tema} onCambio={(tema) => cambiar({ tema })} opciones={[['claro', 'Claro'], ['oscuro', 'Oscuro'], ['sistema', 'Sistema']]} />
      </Ajuste>
      <Ajuste titulo="Tamaño de letra" descripcion="Agranda todo el texto de la aplicación.">
        <Segmentado etiqueta="Tamaño de letra" valor={prefs.letra} onCambio={(letra) => cambiar({ letra })} opciones={[['normal', 'Normal'], ['grande', 'Grande']]} />
      </Ajuste>
      <Ajuste titulo="Mostrar fuentes debajo de cada respuesta" descripcion="Si lo apagas, aún puedes abrir cada fuente con los números [1], [2]…">
        <Interruptor etiqueta="Mostrar fuentes" activo={prefs.mostrarFuentes} onCambio={(mostrarFuentes) => cambiar({ mostrarFuentes })} />
      </Ajuste>
      <Ajuste
        titulo="Leer respuestas en voz alta"
        insignia="Beta"
        descripcion={puedeLeer ? 'Tomo lee cada respuesta al terminar. Puedes detenerlo cuando quieras.' : 'Tu navegador no permite leer en voz alta.'}
      >
        <Interruptor etiqueta="Leer en voz alta" activo={prefs.vozAlta && puedeLeer} onCambio={(vozAlta) => puedeLeer && cambiar({ vozAlta })} />
      </Ajuste>
    </>
  )
}

function Personalizacion() {
  const { prefs, cambiar } = usePreferencias()
  return (
    <>
      <p className="pb-2 text-[0.875rem] leading-relaxed text-tinta-2">
        No hay cuenta: todo esto se guarda solo en este navegador. Tu nombre nunca sale de aquí; la carrera y el nivel se envían solo para adaptar los ejemplos.
      </p>
      <Ajuste titulo="¿Cómo te llamas?" descripcion="Solo para saludarte.">
        <Campo etiqueta="Nombre" valor={prefs.nombre} onCambio={(nombre) => cambiar({ nombre })} placeholder="Tu nombre" />
      </Ajuste>
      <Ajuste titulo="Carrera">
        <Selector etiqueta="Carrera" valor={prefs.carrera} opciones={CARRERAS} onCambio={(carrera) => cambiar({ carrera })} />
      </Ajuste>
      <Ajuste titulo="¿En qué nivel estás?">
        <Selector etiqueta="Nivel" valor={prefs.nivel} opciones={NIVELES} onCambio={(nivel) => cambiar({ nivel })} />
      </Ajuste>
      <Ajuste titulo="Estilo de respuesta" descripcion="Breve: lo esencial. Detallada: con pasos y excepciones.">
        <Segmentado etiqueta="Estilo de respuesta" valor={prefs.estilo} onCambio={(estilo) => cambiar({ estilo })} opciones={[['breve', 'Breve'], ['detallada', 'Detallada']]} />
      </Ajuste>
      <Ajuste titulo="Ejemplos con tu caso" descripcion="Tomo usa tu carrera y nivel para explicar con ejemplos cercanos.">
        <Interruptor etiqueta="Ejemplos con tu caso" activo={prefs.ejemplos} onCambio={(ejemplos) => cambiar({ ejemplos })} />
      </Ajuste>
    </>
  )
}

function Memoria() {
  const { prefs, cambiar, recordar, olvidar } = usePreferencias()
  const [nuevo, setNuevo] = useState('')
  const lleno = prefs.recuerdos.length >= MAX_RECUERDOS
  const agregar = (e) => {
    e.preventDefault()
    if (!nuevo.trim() || lleno) return
    recordar(nuevo)
    setNuevo('')
  }
  return (
    <>
      <Ajuste titulo="Usar la memoria" descripcion={`Datos cortos sobre ti que Tomo tiene en cuenta. Máximo ${MAX_RECUERDOS}.`}>
        <Interruptor etiqueta="Usar la memoria" activo={prefs.memoriaActiva} onCambio={(memoriaActiva) => cambiar({ memoriaActiva })} />
      </Ajuste>
      <div className={prefs.memoriaActiva ? '' : 'pointer-events-none opacity-50'} aria-disabled={!prefs.memoriaActiva}>
        <form onSubmit={agregar} className="flex gap-2 pt-4">
          <input
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            maxLength={120}
            disabled={lleno}
            aria-label="Nuevo recuerdo"
            placeholder={lleno ? 'Memoria llena: borra uno para agregar otro' : 'Ej.: Ya aprobé el inglés B1'}
            className="min-w-0 flex-1 rounded-chip border border-linea bg-superficie px-3.5 py-2.5 text-[0.875rem] text-tinta placeholder:text-tinta-3"
          />
          <button type="submit" disabled={!nuevo.trim() || lleno} className="boton-borde disabled:opacity-40">
            <Plus size={16} /> Agregar
          </button>
        </form>
        <ul className="mt-2">
          <AnimatePresence initial={false}>
            {prefs.recuerdos.map((r) => (
              <motion.li
                key={r.id}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="flex items-center gap-3 border-b border-linea py-3">
                  <span className="flex-1 text-[0.9375rem] text-tinta">{r.texto}</span>
                  <span className="font-mono text-[0.6875rem] text-tinta-3">{new Date(r.fecha).toLocaleDateString('es-EC', { day: 'numeric', month: 'short' })}</span>
                  <button onClick={() => olvidar(r.id)} aria-label={`Olvidar: ${r.texto}`} className="boton-icono size-8">
                    <X size={16} />
                  </button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {prefs.recuerdos.length === 0 && <p className="py-6 text-center text-[0.875rem] text-tinta-3">Aún no hay nada guardado.</p>}
        {prefs.recuerdos.length > 0 && (
          <button onClick={() => olvidar()} className="mt-4 text-[0.8125rem] font-medium text-peligro hover:underline">
            Borrar toda la memoria
          </button>
        )}
      </div>
    </>
  )
}

function Uso() {
  const r = useMemo(() => resumenUso(), [])
  const cifras = [
    [r.preguntasMes, 'preguntas este mes'],
    [r.preguntasHoy, 'preguntas hoy'],
    [r.fuentesAbiertas, 'fuentes abiertas'],
    [r.utiles === null ? '—' : `${r.utiles}%`, 'respuestas útiles'],
  ]
  const max = Math.max(1, ...r.temas.map(([, n]) => n))
  return (
    <>
      <div className="grid grid-cols-2 gap-x-6 gap-y-6 pt-2 sm:grid-cols-4">
        {cifras.map(([valor, etiqueta]) => (
          <div key={etiqueta}>
            <p className="font-display text-[2rem] font-bold leading-none tracking-[-0.03em] text-tinta">{valor}</p>
            <p className="mt-1.5 text-[0.8125rem] text-tinta-3">{etiqueta}</p>
          </div>
        ))}
      </div>
      <p className="kicker mt-9">Lo que más preguntas</p>
      {r.temas.length === 0 ? (
        <p className="mt-3 text-[0.875rem] text-tinta-3">Haz algunas preguntas y aquí verás qué reglamentos consultas más.</p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {r.temas.map(([tema, n]) => (
            <li key={tema} className="grid grid-cols-[9rem_1fr_2rem] items-center gap-3 text-[0.875rem]">
              <span className="truncate text-tinta">{tema}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-hilo">
                <motion.span
                  className="block h-full rounded-full bg-primario dark:bg-acento"
                  initial={{ width: 0 }}
                  animate={{ width: `${(100 * n) / max}%` }}
                  transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                />
              </span>
              <span className="text-right font-mono text-[0.75rem] text-tinta-3">{n}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-9 text-[0.8125rem] text-tinta-3">Estas cifras se calculan en tu navegador. No se envían a ningún lado.</p>
    </>
  )
}

function Datos() {
  const [confirmar, setConfirmar] = useState(false)
  const exportar = () => {
    const datos = {
      exportado: new Date().toISOString(),
      preferencias: leer('tomo:preferencias:v1', {}),
      conversaciones: leerConversaciones(),
      uso: leer('tomo:uso:v1', []),
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'tomo-mis-datos.json' })
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <>
      <p className="pb-2 text-[0.875rem] leading-relaxed text-tinta-2">
        Tomo no tiene cuentas. Tus preferencias, memoria e historial viven solo en este navegador. Las preguntas se envían al servidor para responderlas;
        las opiniones (👍/👎) se guardan de forma anónima para mejorar el asistente.
      </p>
      <Ajuste titulo="Descargar mis datos" descripcion="Un archivo JSON con todo lo que Tomo guardó aquí.">
        <button onClick={exportar} className="boton-borde">
          <Download size={16} /> Descargar
        </button>
      </Ajuste>
      <Ajuste titulo="Borrar todo" descripcion="Preferencias, memoria, historial y estadísticas. No se puede deshacer.">
        {confirmar ? (
          <span className="flex gap-2">
            <button onClick={() => setConfirmar(false)} className="boton-borde">
              Cancelar
            </button>
            <button
              onClick={() => {
                borrarTodo()
                location.reload()
              }}
              className="boton-borde border-peligro/40 text-peligro"
            >
              Sí, borrar
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirmar(true)} className="boton-borde text-peligro">
            <Trash2 size={16} /> Borrar todo
          </button>
        )}
      </Ajuste>
    </>
  )
}

const VISTAS = { general: General, personalizacion: Personalizacion, memoria: Memoria, uso: Uso, datos: Datos }

export default function Configuracion({ pestana, onPestana, onCerrar }) {
  const Vista = VISTAS[pestana] || General
  const titulo = PESTANAS.find(([id]) => id === pestana)?.[1] || 'General'
  return (
    <Modal abierto={Boolean(pestana)} onCerrar={onCerrar} etiqueta="Configuración" className="flex h-[min(40rem,100%)] max-w-[52rem] flex-col sm:flex-row">
      <div className="shrink-0 border-linea px-4 pb-2 pt-5 sm:w-56 sm:border-r sm:px-4 sm:py-6">
        <div className="flex items-center justify-between px-2">
          <p className="font-display text-[1.25rem] font-bold tracking-[-0.02em] text-tinta">Configuración</p>
          <button onClick={onCerrar} aria-label="Cerrar" className="boton-icono sm:hidden">
            <X size={18} />
          </button>
        </div>
        <div role="tablist" aria-orientation="vertical" className="-mx-1 mt-4 flex gap-1 overflow-x-auto px-1 pb-1 sm:flex-col sm:overflow-visible">
          {PESTANAS.map(([id, nombre]) => {
            const activa = id === pestana
            return (
              <button
                key={id}
                role="tab"
                aria-selected={activa}
                onClick={() => onPestana(id)}
                className={`relative shrink-0 rounded-chip px-3 py-2 text-left text-[0.875rem] transition-colors ${activa ? 'font-semibold text-tinta' : 'text-tinta-2 hover:text-tinta'}`}
              >
                {activa && (
                  <motion.span
                    layoutId="pestana-config"
                    className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-primario sm:bottom-2 sm:left-0 sm:right-auto sm:top-2 sm:h-auto sm:w-[3px] dark:bg-acento"
                    transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                  />
                )}
                {nombre}
              </button>
            )
          })}
        </div>
      </div>
      <div role="tabpanel" aria-label={titulo} className="flex min-h-0 flex-1 flex-col">
        <div className="hidden items-center justify-between px-8 pb-1 pt-6 sm:flex">
          <h2 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-tinta">{titulo}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="boton-icono -mr-2">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 sm:px-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={pestana} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
              <Vista />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </Modal>
  )
}
