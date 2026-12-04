// Keys the menus don't register (plain letters, digits, Space, Delete, arrows) are
// handled here, so typing in a text field never triggers them.
import type { Platform } from '@shared/shortcuts'
import { runCommand } from './app-commands'
import { matchRendererKey, shouldHandleKey } from './keymap'
import { isEditable } from './menu-bridge'

export const startKeyboard = (platform: Platform): (() => void) => {
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.isComposing) return
    if (!shouldHandleKey(e, isEditable(e.target))) return
    const id = matchRendererKey(e, platform)
    if (!id) return
    e.preventDefault()
    runCommand(id)
  }
  window.addEventListener('keydown', onKeyDown)
  return () => {
    window.removeEventListener('keydown', onKeyDown)
  }
}
