// Whether the user is quitting the app, not just closing its window: on macOS a closed
// window leaves the app running, so a confirmed close must know which one it was.
import type { UnsavedChoice } from '@shared/ipc'

export interface QuitIntent {
  requested(): void
  answered(choice: UnsavedChoice): void
  saveFinished(ok: boolean): void
  active(): boolean
}

export const createQuitIntent = (): QuitIntent => {
  let quitting = false
  // The prompt was answered with Save, so the next save decides whether to go on.
  let saving = false
  return {
    requested: () => {
      quitting = true
    },
    answered: (choice) => {
      saving = choice === 'save'
      if (choice === 'cancel') quitting = false
    },
    saveFinished: (ok) => {
      if (saving && !ok) quitting = false
      saving = false
    },
    active: () => quitting,
  }
}
