import { describe, expect, it } from 'vitest'
import { etiquetaCita, urlDocumento } from './formato.js'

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

describe('urlDocumento', () => {
  it('abre el PDF en la página citada', () => {
    expect(urlDocumento({ archivo: 'reglamento-de-grado.pdf', pagina: 5 })).toBe('/reglamentos/reglamento-de-grado.pdf#page=5')
  })
})
