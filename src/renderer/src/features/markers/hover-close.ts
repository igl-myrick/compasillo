// A tab popup opened by hovering closes once the pointer has left both the tab and
// the popup for a moment, so the pointer can cross the gap between them.
import { markerPopoverOf, useUiStore } from '../../state/ui-store'

export const HOVER_CLOSE_MS = 250

export type HoverSource = 'tab' | 'popup'

export type HoverClose = {
  /** A popup just opened under the pointer, which is on its tab. */
  arm(): void
  /** The popup stays until Esc or a click outside (it was clicked, or an editor opened). */
  disarm(): void
  enter(source: HoverSource): void
  leave(source: HoverSource): void
}

export const createHoverClose = (close: () => void, delayMs = HOVER_CLOSE_MS): HoverClose => {
  const inside = new Set<HoverSource>()
  let armed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = (): void => {
    clearTimeout(timer)
    timer = undefined
  }
  return {
    arm() {
      cancel()
      armed = true
      inside.clear()
      inside.add('tab')
    },
    disarm() {
      cancel()
      armed = false
      inside.clear()
    },
    enter(source) {
      inside.add(source)
      cancel()
    },
    leave(source) {
      inside.delete(source)
      if (!armed || inside.size > 0) return
      cancel()
      timer = setTimeout(() => {
        armed = false
        close()
      }, delayMs)
    },
  }
}

export const tabHover = createHoverClose(() => {
  const ui = useUiStore.getState()
  if (markerPopoverOf(ui)?.kind === 'tab') ui.closePanel('marker')
})
