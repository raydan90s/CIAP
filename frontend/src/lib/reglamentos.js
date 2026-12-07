// Reglamentos de la biblioteca. "disponible" = ya está procesado y cargado en la Knowledge
// Base. Los demás se muestran como "pronto" para que nadie crea que Tomo ya los conoce.
export const REGLAMENTOS = [
  { id: 'reglamento-de-grado', corto: 'Grado', nombre: 'Reglamento de Grado', articulos: 74, disponible: true },
  { id: 'reglamento-de-disciplina', corto: 'Disciplina', nombre: 'Reglamento de Disciplina', disponible: false },
  { id: 'reglamento-de-becas', corto: 'Becas', nombre: 'Becas y ayudas económicas', disponible: false },
  { id: 'reglamento-de-admision', corto: 'Admisión', nombre: 'Admisión y nivelación', disponible: false },
]

export const DISPONIBLES = REGLAMENTOS.filter((r) => r.disponible)

/** "Grado" para "reglamento-de-grado"; si no se conoce, el título que mandó el backend. */
export function nombreCorto(documento, titulo) {
  return REGLAMENTOS.find((r) => r.id === documento)?.corto || (titulo || 'Documento').replace(/^Reglamento de /i, '')
}

// Preguntas de la bienvenida: una por reglamento disponible, máximo 4 (Hick/Miller).
export const SUGERENCIAS = [
  { reglamento: 'Grado', pregunta: '¿Qué pasa si repruebo una materia por tercera vez?' },
  { reglamento: 'Grado', pregunta: '¿Con qué porcentaje de inasistencia se reprueba una materia?' },
  { reglamento: 'Grado', pregunta: '¿Puedo homologar el inglés con un certificado internacional?' },
  { reglamento: 'Grado', pregunta: '¿Qué necesito para matricularme en la materia integradora?' },
]
