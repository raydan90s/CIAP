/** @type {import('tailwindcss').Config} */
// Los colores salen de variables CSS (src/index.css) para que el tema oscuro sea un cambio de
// variables y no una segunda clase en cada elemento. Cada color tiene UNA regla de uso, la
// misma que en Figma ("Tomo · Color"):
//   fondo      → fondo de la app (azul grisáceo, no gris puro)
//   superficie → tarjetas, panel, menús
//   hilo       → hover suave y pistas de interruptores apagados
//   linea      → bordes y divisores
//   tinta / tinta-2 / tinta-3 → texto principal / secundario / metadatos (nunca párrafos)
//   primario   → la ÚNICA acción principal de cada pantalla y la burbuja del estudiante
//   acento     → la barra del texto citado y la fuente activa (texto, no relleno)
const c = (v) => `rgb(var(--${v}) / <alpha-value>)`

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['selector', '[data-tema="oscuro"]'],
  // En el celular un :hover se queda "pegado" después de tocar: solo en punteros reales.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      // Pantallas bajas (laptops con barra de tareas, ventanas pequeñas): la bienvenida se compacta
      // para caber entera sin scroll.
      screens: {
        bajo: { raw: '(max-height: 820px)' },
        medio: { raw: '(max-height: 660px)' },
        'muy-bajo': { raw: '(max-height: 620px)' },
        'movil-bajo': { raw: '(max-width: 639px) and (max-height: 720px)' },
      },
      colors: {
        fondo: c('fondo'),
        superficie: c('superficie'),
        hilo: c('hilo'),
        linea: c('linea'),
        tinta: { DEFAULT: c('tinta'), 2: c('tinta-2'), 3: c('tinta-3') },
        primario: { DEFAULT: c('primario'), hover: c('primario-hover'), texto: c('sobre-primario') },
        acento: c('acento'),
        peligro: c('peligro'),
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque Variable"', '"Inter Variable"', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'monospace'],
      },
      // Tres radios y ninguno más: marco (composer, modales), panel (tarjetas), chip (botones).
      borderRadius: { marco: '28px', panel: '20px', chip: '12px' },
      boxShadow: {
        tarjeta: '0 1px 2px rgb(15 23 42 / 0.06), 0 12px 32px -8px rgb(27 58 87 / 0.10)',
        composer: '0 1px 2px rgb(15 23 42 / 0.05), 0 18px 50px -12px rgb(27 58 87 / 0.14)',
      },
      letterSpacing: { kicker: '0.2em' },
    },
  },
  plugins: [],
}
