import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/inter'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.jsx'
import { PreferenciasProvider } from './lib/preferencias.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* reducedMotion="user": si el sistema pide menos movimiento, framer-motion lo respeta solo. */}
    <MotionConfig reducedMotion="user">
      <PreferenciasProvider>
        <App />
      </PreferenciasProvider>
    </MotionConfig>
  </StrictMode>,
)
