/** "Art. 12 · pág. 5" / "Art. 12 · págs. 5–6" / "pág. 9" */
export function etiquetaCita(c) {
  const partes = []
  if (c.articulo) partes.push(/^\d/.test(c.articulo) ? `Art. ${c.articulo}` : c.articulo)
  if (c.pagina) {
    partes.push(c.paginaFin && c.paginaFin !== c.pagina ? `págs. ${c.pagina}–${c.paginaFin}` : `pág. ${c.pagina}`)
  }
  return partes.join(' · ') || 'Fragmento'
}

export function urlDocumento(c) {
  const base = `${import.meta.env.BASE_URL || '/'}reglamentos/${encodeURIComponent(c.archivo)}`
  return c.pagina ? `${base}#page=${c.pagina}` : base
}
