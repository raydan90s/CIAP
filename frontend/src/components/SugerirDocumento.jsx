import { useRef, useState } from 'react'
import { Check, FileUp, X } from 'lucide-react'
import Modal from './Modal.jsx'
import Tomo from './Tomo.jsx'
import { sugerirDocumento } from '../lib/api.js'

const MAX_BYTES = 4 * 1024 * 1024 // igual que el backend

const leerBase64 = (archivo) =>
  new Promise((resolver, rechazar) => {
    const lector = new FileReader()
    lector.onload = () => resolver(String(lector.result).split(',')[1])
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'))
    lector.readAsDataURL(archivo)
  })

const campo = 'w-full rounded-chip border border-linea bg-superficie px-3.5 py-2.5 text-[0.9375rem] text-tinta placeholder:text-tinta-3'

/**
 * "+" de la Biblioteca. Cualquiera puede sugerir un reglamento (PDF o enlace), pero no entra
 * a Tomo hasta que el equipo lo revisa: así nadie puede cambiar las respuestas de todos.
 */
export default function SugerirDocumento({ abierto, onCerrar }) {
  const [nombre, setNombre] = useState('')
  const [enlace, setEnlace] = useState('')
  const [comentario, setComentario] = useState('')
  const [archivo, setArchivo] = useState(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [estado, setEstado] = useState('listo') // listo | enviando | enviado
  const [error, setError] = useState('')
  const entrada = useRef(null)

  const cerrar = () => {
    onCerrar()
    setTimeout(() => {
      setNombre('')
      setEnlace('')
      setComentario('')
      setArchivo(null)
      setEstado('listo')
      setError('')
    }, 200)
  }

  const elegir = (f) => {
    setError('')
    if (!f) return
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) return setError('Solo se aceptan archivos PDF.')
    if (f.size > MAX_BYTES) return setError('El PDF supera los 4 MB. Pega mejor el enlace al documento.')
    setArchivo(f)
    if (!nombre) setNombre(f.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').slice(0, 120))
  }

  const enviar = async (e) => {
    e.preventDefault()
    setError('')
    if (!nombre.trim()) return setError('Escribe el nombre del documento.')
    if (!archivo && !enlace.trim()) return setError('Adjunta el PDF o pega un enlace.')
    if (enlace.trim() && !/^https?:\/\//i.test(enlace.trim())) return setError('El enlace debe empezar con https://')
    setEstado('enviando')
    try {
      const datos = { nombre: nombre.trim(), enlace: enlace.trim() || undefined, comentario: comentario.trim() || undefined }
      if (archivo) Object.assign(datos, { pdf: await leerBase64(archivo), nombreArchivo: archivo.name })
      await sugerirDocumento(datos)
      setEstado('enviado')
    } catch (err) {
      setError(err.message || 'No se pudo enviar. Intenta otra vez.')
      setEstado('listo')
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={cerrar} etiqueta="Sugerir un documento" className="max-w-[30rem]">
      {estado === 'enviado' ? (
        <div className="flex flex-col items-center px-6 py-9 text-center">
          <Tomo pose="lee" tamano={96} gesto="leer" entrada />
          <p className="mt-4 flex items-center gap-2 font-display text-[1.25rem] font-bold tracking-[-0.02em] text-tinta">
            <Check size={20} /> ¡Gracias!
          </p>
          <p className="mt-2 max-w-[22rem] text-[0.9375rem] leading-relaxed text-tinta-2">
            El equipo revisará que el documento sea oficial y esté vigente. Si lo aprobamos, aparecerá en la Biblioteca.
          </p>
          <button onClick={cerrar} className="boton-borde mt-6">
            Listo
          </button>
        </div>
      ) : (
        <form onSubmit={enviar} className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-display text-[1.25rem] font-bold tracking-[-0.02em] text-tinta">Sugerir un documento</p>
              <p className="mt-1 text-[0.875rem] leading-relaxed text-tinta-2">
                ¿Falta un reglamento? Envíalo y el equipo lo revisa antes de que Tomo lo use.
              </p>
            </div>
            <button type="button" onClick={cerrar} aria-label="Cerrar" className="boton-icono -mr-2 -mt-1">
              <X size={18} />
            </button>
          </div>

          <label className="mt-5 block">
            <span className="text-[0.8125rem] font-medium text-tinta">Nombre del documento</span>
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={120}
              placeholder="Ej.: Reglamento de Prácticas Preprofesionales"
              className={`${campo} mt-1.5`}
            />
          </label>

          <div
            onDragOver={(e) => {
              e.preventDefault()
              setArrastrando(true)
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => {
              e.preventDefault()
              setArrastrando(false)
              elegir(e.dataTransfer.files?.[0])
            }}
            className={`mt-4 rounded-panel border border-dashed px-4 py-4 transition-colors ${arrastrando ? 'border-acento' : 'border-linea'}`}
          >
            <input ref={entrada} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => elegir(e.target.files?.[0])} />
            {archivo ? (
              <div className="flex items-center gap-3">
                <FileUp size={20} className="shrink-0 text-tinta-2" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.875rem] font-medium text-tinta">{archivo.name}</span>
                  <span className="font-mono text-[0.75rem] text-tinta-3">{Math.max(1, Math.round(archivo.size / 1024))} KB</span>
                </span>
                <button type="button" onClick={() => setArchivo(null)} aria-label="Quitar archivo" className="boton-icono size-8">
                  <X size={16} />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => entrada.current?.click()} className="flex w-full items-center gap-3 text-left">
                <FileUp size={20} className="shrink-0 text-tinta-2" />
                <span className="text-[0.875rem] text-tinta-2">
                  <span className="font-medium text-tinta underline-offset-2 hover:underline">Elige el PDF</span> o arrástralo aquí · máx. 4 MB
                </span>
              </button>
            )}
          </div>

          <label className="mt-4 block">
            <span className="text-[0.8125rem] font-medium text-tinta">
              Enlace <span className="font-normal text-tinta-3">· opcional si adjuntas el PDF</span>
            </span>
            <input
              value={enlace}
              onChange={(e) => setEnlace(e.target.value)}
              maxLength={500}
              inputMode="url"
              placeholder="https://www.espol.edu.ec/…"
              className={`${campo} mt-1.5`}
            />
          </label>

          <label className="mt-4 block">
            <span className="text-[0.8125rem] font-medium text-tinta">
              Comentario <span className="font-normal text-tinta-3">· opcional</span>
            </span>
            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="¿Por qué sería útil? ¿Es la versión vigente?"
              className={`${campo} mt-1.5 resize-none`}
            />
          </label>

          {error && <p className="mt-3 text-[0.8125rem] text-peligro">{error}</p>}

          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={cerrar} className="boton-borde">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={estado === 'enviando'}
              className="rounded-chip bg-primario px-4 py-2.5 text-[0.8125rem] font-semibold text-primario-texto transition-colors hover:bg-primario-hover disabled:opacity-50"
            >
              {estado === 'enviando' ? 'Enviando…' : 'Enviar sugerencia'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
