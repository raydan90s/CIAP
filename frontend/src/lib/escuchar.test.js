import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Reconocedor falso: la prueba decide qué evento llega.
class Falso {
  static ultimo = null
  constructor() {
    Falso.ultimo = this
  }
  start() {}
  abort() {
    this.onend?.()
  }
}

let llamada
beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  vi.stubGlobal('window', { SpeechRecognition: Falso })
  llamada = await import('./llamada.js')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const resultado = (texto, isFinal = true) => ({ results: [Object.assign([{ transcript: texto }], { isFinal })] })

describe('escuchar', () => {
  it('da el texto dicho', async () => {
    const { promesa } = llamada.escuchar({})
    Falso.ultimo.onresult(resultado('¿por qué se pierde una beca?'))
    Falso.ultimo.onend()
    await expect(promesa).resolves.toBe('¿por qué se pierde una beca?')
  })

  it('el silencio no es un fallo', async () => {
    const { promesa } = llamada.escuchar({})
    Falso.ultimo.onerror({ error: 'no-speech' })
    Falso.ultimo.onend()
    await expect(promesa).resolves.toBe('')
  })

  it('sin servicio de voz (Brave, Opera…) falla como "voz", no como micrófono', async () => {
    for (const codigo of ['network', 'service-not-allowed', 'language-not-supported']) {
      const { promesa } = llamada.escuchar({})
      Falso.ultimo.onerror({ error: codigo })
      Falso.ultimo.onend()
      await expect(promesa).rejects.toMatchObject({ tipo: 'voz', codigo })
    }
  })

  it('sin permiso de micrófono falla como "microfono"', async () => {
    const { promesa } = llamada.escuchar({})
    Falso.ultimo.onerror({ error: 'not-allowed' })
    await expect(promesa).rejects.toMatchObject({ tipo: 'microfono' })
  })

  it('si se queda colgado sin resultados ni fin, falla', async () => {
    const { promesa } = llamada.escuchar({})
    const espera = expect(promesa).rejects.toMatchObject({ tipo: 'voz', codigo: 'sin-respuesta' })
    vi.advanceTimersByTime(llamada.MS_SIN_RESPUESTA)
    await espera
  })

  it('una frase larga que sigue llegando no se corta', async () => {
    const { promesa } = llamada.escuchar({})
    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(llamada.MS_SIN_RESPUESTA - 1000)
      Falso.ultimo.onresult(resultado('sigo hablando', false))
    }
    Falso.ultimo.onend()
    await expect(promesa).resolves.toBe('sigo hablando')
  })

  it('cancelar da null', async () => {
    const h = llamada.escuchar({})
    h.cancelar()
    await expect(h.promesa).resolves.toBe(null)
  })
})
