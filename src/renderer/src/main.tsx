import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { registerAppCommands, runCommand, startCommandSync } from './app/app-commands'
import { startKeyboard } from './app/keyboard'
import { startMenuBridge } from './app/menu-bridge'
import { startDocumentSync } from './features/files/document-sync'
import { applyTheme } from './app/theme'
import { buildTheme } from './render/tokens'
import { useThemeStore } from './state/theme-store'
import { useUiStore } from './state/ui-store'
import './app/global.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')
const root = rootElement

// Built once; the chrome and the canvas read the same object.
const theme = buildTheme()
applyTheme(document.documentElement.style, theme)
useThemeStore.getState().setTheme(theme)

async function start(): Promise<void> {
  // The platform comes from main, never from the user agent.
  const info = await window.api.getAppInfo()
  const ui = useUiStore.getState()
  ui.setAppInfo(info)

  registerAppCommands()
  startMenuBridge(runCommand, (labels) => {
    useUiStore.getState().setKeyLabels(labels)
  })
  startCommandSync()
  startDocumentSync()
  startKeyboard(info.platform)

  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void start()
