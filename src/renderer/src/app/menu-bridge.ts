// Connects the native menus to the renderer: menu clicks arrive as command IDs, and
// main learns when a text field has focus (so Undo, Copy … act on the text) and how
// the user's keyboard labels the position-based keys.
import type { CommandId } from '@shared/shortcuts'
import { readKeyLabels } from './keymap'

const NON_TEXT_INPUTS = new Set([
  'button',
  'checkbox',
  'radio',
  'submit',
  'reset',
  'range',
  'color',
  'file',
  'image',
])

export const isEditable = (el: EventTarget | null): boolean => {
  if (!(el instanceof HTMLElement)) return false
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(el.type)
  return el instanceof HTMLTextAreaElement || el.isContentEditable
}

export const startMenuBridge = (
  run: (id: CommandId) => void,
  onLabels: (labels: Readonly<Record<string, string>>) => void,
): (() => void) => {
  const stopCommands = window.api.onMenuCommand(run)

  let textFocus = false
  const reportFocus = (): void => {
    const focused = isEditable(document.activeElement)
    if (focused === textFocus) return
    textFocus = focused
    window.api.setTextFocus(focused)
  }
  // focusout fires before focus lands elsewhere, so check once the move is done.
  const onFocusChange = (): void => {
    queueMicrotask(reportFocus)
  }

  const sendLabels = (): void => {
    void readKeyLabels().then((labels) => {
      onLabels(labels)
      window.api.setKeyLabels({ ...labels })
    })
  }

  // Removing the focused element (a closed dialog) fires no focusout, which would leave
  // Undo and Select All aimed at a text field that is gone.
  const removals = new MutationObserver(onFocusChange)
  removals.observe(document.body, { childList: true, subtree: true })
  document.addEventListener('focusin', onFocusChange)
  document.addEventListener('focusout', onFocusChange)
  window.addEventListener('focus', sendLabels)
  sendLabels()

  return () => {
    stopCommands()
    removals.disconnect()
    document.removeEventListener('focusin', onFocusChange)
    document.removeEventListener('focusout', onFocusChange)
    window.removeEventListener('focus', sendLabels)
  }
}
