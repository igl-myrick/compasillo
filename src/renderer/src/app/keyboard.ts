// Keys the menus don't register (plain letters, digits, Space, Delete, arrows) are
// handled here, so typing in a text field never triggers them.
import type { Platform } from '@shared/shortcuts'
import { isCommandEnabled, runCommand } from './app-commands'
import { matchEditKey, matchRendererKey, shouldHandleKey } from './keymap'
import { isEditable } from './menu-bridge'

export const startKeyboard = (platform: Platform): (() => void) => {
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.isComposing) return
    if (!shouldHandleKey(e, isEditable(e.target))) return
    const id = matchRendererKey(e, platform) ?? matchEditKey(e, platform)
    // A disabled command leaves the key to the browser: Esc cancels a dialog and
    // Space presses a focused button.
    if (!id || !isCommandEnabled(id)) return
    e.preventDefault()
    runCommand(id, { key: e.key })
  }
  window.addEventListener('keydown', onKeyDown)
  return () => {
    window.removeEventListener('keydown', onKeyDown)
  }
}
