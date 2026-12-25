// When Showcase's floating controls show (UI_SPEC §9), kept apart from React and the
// clock so it can be tested.

export const HIDE_AFTER_MS = 2000

export type ControlsVisibility = {
  readonly visible: boolean
  moved: () => void
  playbackStarted: () => void
  playbackStopped: () => void
  /** The keyboard is on one of the controls, which keeps them up. */
  focusChanged: (inside: boolean) => void
  dispose: () => void
}

export const createControlsVisibility = (deps: {
  /** Returns a function that cancels it. */
  setTimer: (cb: () => void, ms: number) => () => void
  onChange: (visible: boolean) => void
}): ControlsVisibility => {
  let visible = true
  let focused = false
  let cancel: (() => void) | null = null

  const show = (on: boolean): void => {
    if (visible === on) return
    visible = on
    deps.onChange(on)
  }
  const stopTimer = (): void => {
    cancel?.()
    cancel = null
  }
  const hideSoon = (): void => {
    stopTimer()
    if (focused) return
    cancel = deps.setTimer(() => {
      cancel = null
      show(false)
    }, HIDE_AFTER_MS)
  }
  const showForNow = (): void => {
    show(true)
    hideSoon()
  }

  hideSoon()
  return {
    get visible() {
      return visible
    },
    moved: showForNow,
    playbackStarted: () => {
      if (focused) return
      stopTimer()
      show(false)
    },
    playbackStopped: showForNow,
    focusChanged: (inside) => {
      if (focused === inside) return
      focused = inside
      showForNow()
    },
    dispose: stopTimer,
  }
}
