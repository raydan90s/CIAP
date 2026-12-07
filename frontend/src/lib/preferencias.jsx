import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { guardar, leer } from './almacen.js'

const CLAVE = 'tomo:preferencias:v1'
export const MAX_RECUERDOS = 6 // el backend usa como máximo 6

export const PREFERENCIAS_INICIALES = {
  // General
  tema: 'sistema', // claro | oscuro | sistema
  letra: 'normal', // normal | grande
  mostrarFuentes: true,
  vozAlta: false,
  // Personalización (sin cuenta: vive en este navegador)
  nombre: '',
  carrera: '',
  nivel: '',
  estilo: 'breve', // breve | detallada
  ejemplos: true,
  // Memoria
  memoriaActiva: true,
  recuerdos: [], // [{ id, texto, fecha }]
}

/**
 * Lo que viaja al servidor con cada pregunta. El nombre NUNCA sale del navegador: solo
 * sirve para saludar. Carrera y nivel solo si "Ejemplos con tu caso" está activo, y los
 * recuerdos solo si la memoria está encendida.
 */
export function perfilParaApi(p) {
  const perfil = { estilo: p.estilo }
  if (p.ejemplos) {
    if (p.carrera) perfil.carrera = p.carrera
    if (p.nivel) perfil.nivel = p.nivel
  }
  if (p.memoriaActiva && p.recuerdos.length) {
    perfil.recuerdos = p.recuerdos.slice(0, MAX_RECUERDOS).map((r) => r.texto)
  }
  return perfil
}

export function temaEfectivo(tema, sistemaOscuro) {
  if (tema === 'sistema') return sistemaOscuro ? 'oscuro' : 'claro'
  return tema
}

const Contexto = createContext(null)

export function PreferenciasProvider({ children }) {
  const [prefs, setPrefs] = useState(() => ({ ...PREFERENCIAS_INICIALES, ...leer(CLAVE, {}) }))
  const [sistemaOscuro, setSistemaOscuro] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches,
  )

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const cambio = (e) => setSistemaOscuro(e.matches)
    mq.addEventListener('change', cambio)
    return () => mq.removeEventListener('change', cambio)
  }, [])

  useEffect(() => {
    guardar(CLAVE, prefs)
    const raiz = document.documentElement
    const tema = temaEfectivo(prefs.tema, sistemaOscuro)
    raiz.dataset.tema = tema
    if (prefs.letra === 'grande') raiz.dataset.letra = 'grande'
    else delete raiz.dataset.letra
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'oscuro' ? '#0B1220' : '#F4F6FA')
  }, [prefs, sistemaOscuro])

  const cambiar = useCallback((parcial) => setPrefs((p) => ({ ...p, ...parcial })), [])

  const recordar = useCallback((texto) => {
    const limpio = texto.trim().slice(0, 120)
    if (!limpio) return
    setPrefs((p) => {
      if (p.recuerdos.some((r) => r.texto.toLowerCase() === limpio.toLowerCase())) return p
      const nuevo = { id: crypto.randomUUID?.() || String(Date.now()), texto: limpio, fecha: Date.now() }
      return { ...p, recuerdos: [nuevo, ...p.recuerdos].slice(0, MAX_RECUERDOS) }
    })
  }, [])

  const olvidar = useCallback((id) => setPrefs((p) => ({ ...p, recuerdos: id ? p.recuerdos.filter((r) => r.id !== id) : [] })), [])

  const valor = useMemo(() => ({ prefs, cambiar, recordar, olvidar }), [prefs, cambiar, recordar, olvidar])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function usePreferencias() {
  const ctx = useContext(Contexto)
  if (!ctx) throw new Error('usePreferencias fuera de PreferenciasProvider')
  return ctx
}
