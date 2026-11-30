// Respuestas de EJEMPLO para trabajar la interfaz sin AWS.
// No son texto real de ningún reglamento: se muestran marcadas como demo.

const SIN_INFO = 'No tengo esa información en los reglamentos disponibles.'
const FUERA_DE_TEMA = /parqueadero|mundial|f[úu]tbol|clima|biblioteca|precio|cu[aá]nto cuesta|999/i

const espera = (ms) => new Promise((r) => setTimeout(r, ms))

export async function respuestaDemo(pregunta, sessionId) {
  await espera(700 + Math.random() * 600)
  const sesion = sessionId || `demo-${Math.random().toString(36).slice(2, 10)}`

  if (FUERA_DE_TEMA.test(pregunta)) {
    return { respuesta: SIN_INFO, sinInformacion: true, segmentos: [{ texto: SIN_INFO, fuentes: [] }], citas: [], sessionId: sesion }
  }

  const partes = [
    'Respuesta de demostración: según el Artículo 12, este párrafo representa lo que diría el reglamento',
    ' y aparece con su cita a la derecha. ',
    'Una segunda idea vendría respaldada por el Artículo 13, en otra página.',
  ]
  return {
    respuesta: partes.join(''),
    sinInformacion: false,
    segmentos: [
      { texto: partes[0], fuentes: [1] },
      { texto: partes[1], fuentes: [] },
      { texto: partes[2], fuentes: [2] },
    ],
    citas: [
      {
        id: 1, documento: 'reglamento-de-grado', titulo: 'Reglamento de Grado (demo)', archivo: 'reglamento-de-grado.pdf',
        articulo: '12', pagina: 5, paginaFin: 6,
        texto: 'Texto de ejemplo del fragmento recuperado. Cuando conecten la API, aquí aparecerá el texto real del artículo citado.',
      },
      {
        id: 2, documento: 'reglamento-de-grado', titulo: 'Reglamento de Grado (demo)', archivo: 'reglamento-de-grado.pdf',
        articulo: '13', pagina: 7, paginaFin: null,
        texto: 'Otro fragmento de ejemplo. Pulsa «Ver en el PDF» para abrir el documento en la página citada.',
      },
    ],
    sessionId: sesion,
  }
}
