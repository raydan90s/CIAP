/** "Art. 12 · pág. 5" / "Art. 12 · págs. 5–6" / "pág. 9" */
export function etiquetaCita(c) {
  const partes = []
  if (c.articulo) partes.push(/^\d/.test(c.articulo) ? `Art. ${c.articulo}` : c.articulo)
  if (c.pagina) {
    partes.push(c.paginaFin && c.paginaFin !== c.pagina ? `págs. ${c.pagina}–${c.paginaFin}` : `pág. ${c.pagina}`)
  }
  return partes.join(' · ') || 'Fragmento'
}

/** "Art. 29" o, para disposiciones, el nombre tal cual. */
export function numeroArticulo(c) {
  if (!c.articulo) return '—'
  return /^\d/.test(c.articulo) ? `Art. ${c.articulo}` : c.articulo
}

/** "pág. 9" / "págs. 9–10" */
export function paginas(c) {
  if (!c.pagina) return ''
  return c.paginaFin && c.paginaFin !== c.pagina ? `págs. ${c.pagina}–${c.paginaFin}` : `pág. ${c.pagina}`
}

/** Nombre del artículo a partir de su texto: "Artículo 29.- Pérdida de carrera. - Además…" → "Pérdida de carrera". */
export function tituloArticulo(c) {
  const m = /^\s*Art[íi]culo\s+[\d.]+(?:\s*(?:bis|ter))?\s*\.?\s*[-–]\s*([^.]{3,90})\./i.exec(c.texto || '')
  return m ? m[1].trim() : ''
}

/** El texto del artículo sin su encabezado ("Artículo 29.- Pérdida de carrera. - "), que ya se muestra aparte. */
export function cuerpoArticulo(c) {
  const texto = c.texto || ''
  if (!tituloArticulo(c)) return texto
  return texto.replace(/^\s*Art[íi]culo\s+[\d.]+(?:\s*(?:bis|ter))?\s*\.?\s*[-–]\s*[^.]{3,90}\.\s*(?:[-–]\s*)?/i, '')
}

export function urlDocumento(c) {
  const base = `${import.meta.env.BASE_URL || '/'}reglamentos/${encodeURIComponent(c.archivo)}`
  return c.pagina ? `${base}#page=${c.pagina}` : base
}

/** Texto para "Copiar": la respuesta y sus fuentes, listo para pegar en un correo o solicitud. */
export function textoParaCopiar(m) {
  const fuentes = (m.citas || []).map((c) => `[${c.id}] ${c.titulo || 'Reglamento'}, ${etiquetaCita(c)}`)
  return [m.respuesta, fuentes.length ? `\nFuentes:\n${fuentes.join('\n')}` : ''].join('').trim()
}

export function iniciales(nombre) {
  const partes = (nombre || '').trim().split(/\s+/).filter(Boolean)
  if (!partes.length) return ''
  return (partes[0][0] + (partes[1]?.[0] || '')).toUpperCase()
}
