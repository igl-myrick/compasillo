// The app's file actions, bound to the preload API. Kept apart from file-actions.ts so
// its tests can run without a window.
import { openShowcase } from '../showcase/open-showcase'
import { createFileActions } from './file-actions'
import { renderThumbnail } from './thumbnail'

/** Fields commit on blur, and a menu shortcut doesn't blur them. */
const commitTyping = (): void => {
  const field = document.activeElement
  if (!(field instanceof HTMLInputElement)) return
  field.blur()
  field.focus()
}

// open-showcase.ts imports this module too, so it is only used once called.
export const fileActions = createFileActions(window.api, commitTyping, renderThumbnail, () => {
  openShowcase('start')
})
