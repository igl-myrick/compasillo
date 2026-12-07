// Holds a window's close while the arrangement has unsaved changes, so the renderer can
// ask Save / Don't Save / Cancel first. Quitting closes the window, so it's covered too.

export interface CloseGuard {
  onClose(event: { preventDefault(): void }): void
  /** The renderer said it's fine to leave: the next close goes through. */
  confirmed(): void
  /** The unsaved prompt was answered; if the window is still open, a later close asks again. */
  settled(): void
}

export const createCloseGuard = (deps: { isDirty(): boolean; ask(): void }): CloseGuard => {
  let allowed = false
  let asking = false
  return {
    onClose: (event) => {
      if (allowed || !deps.isDirty()) return
      event.preventDefault()
      if (asking) return
      asking = true
      deps.ask()
    },
    confirmed: () => {
      allowed = true
      asking = false
    },
    settled: () => {
      asking = false
    },
  }
}
