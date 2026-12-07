import { guardar, leer } from './almacen.js'

// Estadísticas de "Configuración → Uso". Solo en este navegador; nunca se envían.
const CLAVE = 'tomo:uso:v1'
const MAX_EVENTOS = 1500

export function registrar(evento) {
  const eventos = leer(CLAVE, [])
  eventos.push({ ...evento, ts: Date.now() })
  guardar(CLAVE, eventos.slice(-MAX_EVENTOS))
}

export function resumenUso(eventos = leer(CLAVE, []), ahora = new Date()) {
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).getTime()
  const inicioDia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime()
  const delMes = eventos.filter((e) => e.ts >= inicioMes)
  const preguntas = delMes.filter((e) => e.tipo === 'pregunta')
  const opiniones = delMes.filter((e) => e.tipo === 'opinion')
  const temas = {}
  for (const e of preguntas) for (const d of e.documentos || []) temas[d] = (temas[d] || 0) + 1
  return {
    preguntasMes: preguntas.length,
    preguntasHoy: eventos.filter((e) => e.tipo === 'pregunta' && e.ts >= inicioDia).length,
    fuentesAbiertas: delMes.filter((e) => e.tipo === 'fuente').length,
    utiles: opiniones.length ? Math.round((100 * opiniones.filter((e) => e.util).length) / opiniones.length) : null,
    temas: Object.entries(temas)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4),
  }
}
