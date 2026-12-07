import { describe, expect, it } from 'vitest'
import { cuerpoArticulo, etiquetaCita, iniciales, numeroArticulo, paginas, textoParaCopiar, tituloArticulo, urlDocumento } from './formato.js'
import { perfilParaApi, PREFERENCIAS_INICIALES, temaEfectivo } from './preferencias.jsx'
import { resumenUso } from './uso.js'

describe('etiquetaCita', () => {
  it('artículo y rango de páginas', () => {
    expect(etiquetaCita({ articulo: '12', pagina: 5, paginaFin: 6 })).toBe('Art. 12 · págs. 5–6')
  })
  it('solo página (PDF sin dividir)', () => {
    expect(etiquetaCita({ articulo: null, pagina: 9 })).toBe('pág. 9')
  })
  it('disposiciones no llevan "Art."', () => {
    expect(etiquetaCita({ articulo: 'Disposición transitoria primera', pagina: 20, paginaFin: 20 }))
      .toBe('Disposición transitoria primera · pág. 20')
  })
})

describe('partes de una fuente', () => {
  it('número, páginas y título del artículo', () => {
    const c = { articulo: '29', pagina: 9, texto: 'Artículo 29.- Pérdida de carrera. - Además de lo indicado…' }
    expect(numeroArticulo(c)).toBe('Art. 29')
    expect(paginas(c)).toBe('pág. 9')
    expect(tituloArticulo(c)).toBe('Pérdida de carrera')
  })
  it('sin título reconocible devuelve vacío', () => {
    expect(tituloArticulo({ texto: 'Texto suelto sin encabezado' })).toBe('')
  })
  it('artículo con subnúmero', () => {
    expect(tituloArticulo({ texto: 'Artículo 61.1.- Prácticas en el exterior. - Los…' })).toBe('Prácticas en el exterior')
  })
})

describe('urlDocumento', () => {
  it('abre el PDF en la página citada', () => {
    expect(urlDocumento({ archivo: 'reglamento-de-grado.pdf', pagina: 5 })).toBe('/reglamentos/reglamento-de-grado.pdf#page=5')
  })
})

describe('textoParaCopiar', () => {
  it('incluye las fuentes', () => {
    const t = textoParaCopiar({ respuesta: 'Hasta tres veces.', citas: [{ id: 1, titulo: 'Reglamento de Grado', articulo: '29', pagina: 9 }] })
    expect(t).toBe('Hasta tres veces.\nFuentes:\n[1] Reglamento de Grado, Art. 29 · pág. 9')
  })
})

describe('perfilParaApi', () => {
  const base = { ...PREFERENCIAS_INICIALES, nombre: 'Diego', carrera: 'Computación', nivel: '6.º semestre', recuerdos: [{ id: 'a', texto: 'Tiene beca' }] }
  it('nunca envía el nombre', () => {
    expect(perfilParaApi(base)).toEqual({ estilo: 'breve', carrera: 'Computación', nivel: '6.º semestre', recuerdos: ['Tiene beca'] })
  })
  it('respeta los interruptores', () => {
    expect(perfilParaApi({ ...base, ejemplos: false, memoriaActiva: false })).toEqual({ estilo: 'breve' })
  })
})

describe('temaEfectivo', () => {
  it('sistema sigue al sistema operativo', () => {
    expect(temaEfectivo('sistema', true)).toBe('oscuro')
    expect(temaEfectivo('claro', true)).toBe('claro')
  })
})

describe('resumenUso', () => {
  it('cuenta el mes, el día y los temas', () => {
    const ahora = new Date(2026, 11, 6, 12)
    const hoy = ahora.getTime()
    const eventos = [
      { tipo: 'pregunta', ts: hoy, documentos: ['Grado'] },
      { tipo: 'pregunta', ts: hoy - 86400000, documentos: ['Grado', 'Becas'] },
      { tipo: 'pregunta', ts: new Date(2026, 10, 30).getTime(), documentos: ['Becas'] },
      { tipo: 'fuente', ts: hoy },
      { tipo: 'opinion', ts: hoy, util: true },
      { tipo: 'opinion', ts: hoy, util: false },
    ]
    const r = resumenUso(eventos, ahora)
    expect(r.preguntasMes).toBe(2)
    expect(r.preguntasHoy).toBe(1)
    expect(r.fuentesAbiertas).toBe(1)
    expect(r.utiles).toBe(50)
    expect(r.temas).toEqual([['Grado', 2], ['Becas', 1]])
  })
})

describe('iniciales', () => {
  it('dos letras', () => {
    expect(iniciales('diego parrales')).toBe('DP')
    expect(iniciales('')).toBe('')
  })
})

describe('cuerpoArticulo', () => {
  it('quita el encabezado del artículo', () => {
    expect(cuerpoArticulo({ texto: 'Artículo 29.- Pérdida de carrera. - Además, el estudiante…' })).toBe('Además, el estudiante…')
  })
  it('deja el texto intacto si no hay encabezado', () => {
    expect(cuerpoArticulo({ texto: 'Disposición general primera…' })).toBe('Disposición general primera…')
  })
})
