// Closing the window and quitting the app. With unsaved changes the close waits while the
// renderer asks Save / Don't Save / Cancel. Quitting closes the window too, but on macOS a
// closed window leaves the app running, so a confirmed close must know which one it was.
import type { UnsavedChoice } from '@shared/ipc'

export interface Leaving {
  /** A new window: nothing has been asked or confirmed for it yet. */
  windowOpened(window: { isDirty(): boolean; ask(): void }): void
  /** The window is about to close; held back while there are unsaved changes. */
  closing(event: { preventDefault(): void }): void
  /** The user asked to quit the app, before any window closes. */
  quitting(): void
  /** The unsaved prompt was answered; if the window stays open, a later close asks again. */
  answered(choice: UnsavedChoice): void
  saveFinished(ok: boolean): void
  /** The renderer said it's fine to leave: closes the window, and quits if that's how it began. */
  confirmed(): void
}

export const createLeaving = (app: { closeWindow(): void; quit(): void }): Leaving => {
  let window: { isDirty(): boolean; ask(): void } | null = null
  let allowed = false
  let asking = false
  let quitting = false
  // The prompt was answered with Save, so the next save decides whether to go on.
  let saving = false
  return {
    windowOpened: (opened) => {
      window = opened
      allowed = false
      asking = false
    },
    closing: (event) => {
      if (allowed || !window?.isDirty()) return
      event.preventDefault()
      if (asking) return
      asking = true
      window.ask()
    },
    quitting: () => {
      quitting = true
    },
    answered: (choice) => {
      asking = false
      saving = choice === 'save'
      if (choice === 'cancel') quitting = false
    },
    saveFinished: (ok) => {
      if (saving && !ok) quitting = false
      saving = false
    },
    confirmed: () => {
      allowed = true
      asking = false
      app.closeWindow()
      if (quitting) app.quit()
    },
  }
}
