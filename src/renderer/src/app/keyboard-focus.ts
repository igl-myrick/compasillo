// Whether a control was reached with the keyboard. :focus-visible alone isn't enough:
// when the window regains focus (Alt+Tab, entering full screen), Chromium starts
// matching it on a control that was clicked with the mouse.

let clicked: Element | null = null

export const reachedByKeyboard = (el: Element): boolean =>
  el !== clicked && el.matches(':focus-visible')

export const trackClickedControl = (): (() => void) => {
  const onPointerDown = (e: PointerEvent): void => {
    clicked = e.target instanceof Element ? e.target.closest('button, input, select') : null
  }
  // Coming back to it later with Tab counts as the keyboard again.
  const onFocusIn = (e: FocusEvent): void => {
    if (e.target !== clicked) clicked = null
  }
  // Capturing, so it's up to date before any other handler asks.
  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('focusin', onFocusIn, true)
  return () => {
    window.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('focusin', onFocusIn, true)
  }
}
