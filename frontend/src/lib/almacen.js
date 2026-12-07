// localStorage con red de seguridad: en modo privado o con el almacenamiento lleno, la app
// sigue funcionando (solo no recuerda). Todo lo de Tomo vive bajo el prefijo "tomo:".

export function leer(clave, porDefecto) {
  try {
    const crudo = localStorage.getItem(clave)
    return crudo ? JSON.parse(crudo) : porDefecto
  } catch {
    return porDefecto
  }
}

export function guardar(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor))
  } catch {
    /* sin espacio o bloqueado: se ignora */
  }
}

export function borrarTodo() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('tomo:'))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* nada que borrar */
  }
}
