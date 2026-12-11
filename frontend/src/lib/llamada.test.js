import { describe, expect, it } from 'vitest'
import { esCharla } from './llamada.js'

describe('esCharla', () => {
  it('reconoce saludos y cierres: sin "déjame revisar el reglamento"', () => {
    for (const t of ['Hola', 'Hola Tomo, ¿cómo estás?', 'no así estoy', 'No te preocupes, no me expliques más',
      'No, no pasa nada, ya podemos dejarlo hasta aquí la conversación', 'Muchas gracias por la información', 'hola, ¿cómo te llamas?', '¿cuál es tu nombre?', 'Chao chao']) {
      expect(esCharla(t), t).toBe(true)
    }
  })

  it('una pregunta o un "sí" sí busca', () => {
    for (const t of ['¿Cómo funcionan las becas?', 'no puedo pagar la matrícula', 'sí', 'quiero terminar la carrera', '']) {
      expect(esCharla(t), t).toBe(false)
    }
  })
})
