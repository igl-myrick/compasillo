import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { registerAppCommands, runCommand, startCommandSync } from './app/app-commands'
import { startKeyboard } from './app/keyboard'
import { startMenuBridge } from './app/menu-bridge'
import { applyTheme } from './app/theme'
import { buildTheme } from './render/tokens'
import { useUiStore } from './state/ui-store'
import './app/global.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')
const root = rootElement

applyTheme(document.documentElement.style, buildTheme())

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
  startKeyboard(info.platform)

  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void start()
