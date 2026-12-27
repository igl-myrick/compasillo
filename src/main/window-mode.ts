// What the window does while Showcase is open: the menu bar gets out of a recording's
// way in full screen, and the display stays awake while it plays.
import type { AppPlatform } from '@shared/ipc'

export type WindowModeDeps = {
  platform: AppPlatform
  setMenuBarVisible: (on: boolean) => void
  /** Keeps the display awake until stopBlocker gets the returned id. */
  startBlocker: () => number
  stopBlocker: (id: number) => void
}

export type WindowMode = {
  fullScreenChanged: (on: boolean) => void
  showcaseChanged: (state: { active: boolean; playing: boolean }) => void
  /** The window closed or its page crashed. */
  reset: () => void
}

export const createWindowMode = (deps: WindowModeDeps): WindowMode => {
  let fullScreen = false
  let showcase = { active: false, playing: false }
  let menuBarHidden = false
  let blocker: number | null = null

  const apply = (): void => {
    // macOS hides its menu bar in full screen by itself.
    const hide = deps.platform !== 'darwin' && showcase.active && fullScreen
    if (hide !== menuBarHidden) {
      menuBarHidden = hide
      deps.setMenuBarVisible(!hide)
    }
    const awake = showcase.active && showcase.playing
    if (awake && blocker === null) blocker = deps.startBlocker()
    if (!awake && blocker !== null) {
      deps.stopBlocker(blocker)
      blocker = null
    }
  }

  return {
    fullScreenChanged: (on) => {
      fullScreen = on
      // Electron puts back the visibility it saved on entering, which may be hidden.
      if (!on && deps.platform !== 'darwin') {
        menuBarHidden = false
        deps.setMenuBarVisible(true)
      }
      apply()
    },
    showcaseChanged: (state) => {
      showcase = state
      apply()
    },
    reset: () => {
      showcase = { active: false, playing: false }
      apply()
    },
  }
}
