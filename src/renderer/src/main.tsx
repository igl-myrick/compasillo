import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { registerAppCommands, runCommand, startCommandSync } from './app/app-commands'
import { startKeyboard } from './app/keyboard'
import { startMenuBridge } from './app/menu-bridge'
import { fileActions } from './features/files/app-file-actions'
import { startDocumentSync } from './features/files/document-sync'
import { applyTheme } from './app/theme'
import { buildTheme } from './render/tokens'
import { applySettingsView, startSettingsSync } from './state/settings-store'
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
  // Remembered preferences are in place before the first render, so nothing flickers.
  applySettingsView(await window.api.getSettings())
  startSettingsSync(window.api)
  // Main changes the recent list itself after a save or an open.
  window.api.onSettingsChanged(applySettingsView)
  // File › Open Recent.
  window.api.onOpenPath((path) => {
    void fileActions.openPath(path)
  })

  registerAppCommands()
  startMenuBridge(runCommand, (labels) => {
    useUiStore.getState().setKeyLabels(labels)
  })
  startCommandSync()
  startDocumentSync()
  // Closing the window or quitting with unsaved changes: main holds the close until
  // the user has answered here.
  window.api.onCloseRequested(() => {
    void fileActions.confirmLeave().then((ok) => {
      if (ok) window.api.confirmClose()
    })
  })
  startKeyboard(info.platform)

  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )

  // Files double-clicked to launch the app. Each asks first if the one before it was
  // changed; the last one stays open.
  for (const path of await window.api.takeLaunchPaths()) await fileActions.openPath(path)
}

void start()
