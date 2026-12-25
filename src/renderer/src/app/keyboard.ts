// Keys the menus don't register (plain letters, digits, Space, Delete, arrows) are
// handled here, so typing in a text field never triggers them.
import type { Platform } from '@shared/shortcuts'
import { isCommandEnabled, runCommand } from './app-commands'
import { reachedByKeyboard, trackClickedControl } from './keyboard-focus'
import { matchEditKey, matchRendererKey, shouldHandleKey } from './keymap'
import { isEditable } from './menu-bridge'

/** Focus is in a popover (split, tempo, key, colors): its plain keys aren't the notes'. */
const inPopover = (el: EventTarget | null): boolean =>
  el instanceof Element && el.closest('[role="dialog"]') !== null

/** Reached with Tab, so Space presses it; one clicked with the mouse leaves Space to playback. */
const spaceBelongsTo = (el: EventTarget | null): boolean =>
  el instanceof Element && el.matches('button, [role="switch"], select') && reachedByKeyboard(el)

export const startKeyboard = (platform: Platform): (() => void) => {
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.isComposing) return
    if (!shouldHandleKey(e, isEditable(e.target))) return
    // Ctrl or Cmd chords (undo, copy) still act on the arrangement, except with an arrow.
    if (inPopover(e.target) && (e.key.startsWith('Arrow') || !(e.ctrlKey || e.metaKey))) return
    if (e.key === ' ' && spaceBelongsTo(e.target)) return
    const id = matchRendererKey(e, platform) ?? matchEditKey(e, platform)
    // A disabled command leaves the key to the browser: Esc cancels a dialog and
    // Space presses a focused button.
    if (!id || !isCommandEnabled(id)) return
    e.preventDefault()
    // Holding Space must not start and stop over and over.
    if (id === 'playback.toggle' && e.repeat) return
    runCommand(id, { key: e.key })
  }
  const stopTracking = trackClickedControl()
  window.addEventListener('keydown', onKeyDown)
  return () => {
    stopTracking()
    window.removeEventListener('keydown', onKeyDown)
  }
}
