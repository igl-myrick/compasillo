import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { registerAppCommands, runCommand, startCommandSync } from './app/app-commands'
import { startKeyboard } from './app/keyboard'
import { startMenuBridge } from './app/menu-bridge'
import { fileActions } from './features/files/app-file-actions'
import { startDocumentSync } from './features/files/document-sync'
import { isDirty } from './state/document-store'
import { applySettingsView, startSettingsSync } from './state/settings-store'
import { startThemeSync } from './state/theme-sync'
import { useUiStore } from './state/ui-store'
import './app/global.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')
const root = rootElement

// The chrome and the canvas read the same theme, which follows the project's hand colors.
startThemeSync()

/** A save on the way out also draws the start screen's picture, which isn't worth a long wait. */
const MAX_THUMBNAIL_WAIT_MS = 1000

async function closeWhenSaved(): Promise<void> {
  if (!(await fileActions.confirmLeave())) return
  const wasDirty = isDirty()
  const tooLong = new Promise((resolve) => setTimeout(resolve, MAX_THUMBNAIL_WAIT_MS))
  await Promise.race([fileActions.thumbnailStored(), tooLong])
  // Something was edited during the wait, so ask about that too.
  if (!wasDirty && isDirty()) await closeWhenSaved()
  else window.api.confirmClose()
}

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
  window.api.onFullScreenChanged((on) => {
    ui.setFullScreen(on)
  })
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
    void closeWhenSaved()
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
