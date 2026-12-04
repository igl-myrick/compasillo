import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { applyTheme } from './app/theme'
import { buildTheme } from './render/tokens'
import './app/global.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')

applyTheme(document.documentElement.style, buildTheme())

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
