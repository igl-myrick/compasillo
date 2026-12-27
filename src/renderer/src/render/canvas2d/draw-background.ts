import type { DrawContext } from '../renderer'
import type { Background } from '../tokens'
import type { Orientation } from '../transform'

/** The gradient runs along the time axis: away from the keyboard in both views. */
export const drawBackground = (
  ctx: DrawContext,
  background: Background,
  orientation: Orientation,
  size: { width: number; height: number },
): void => {
  if (background.kind === 'solid') {
    ctx.fillStyle = background.color
    ctx.fillRect(0, 0, size.width, size.height)
    return
  }
  const gradient =
    orientation === 'falling'
      ? ctx.createLinearGradient(0, 0, 0, size.height)
      : ctx.createLinearGradient(0, 0, size.width, 0)
  gradient.addColorStop(0, background.top)
  gradient.addColorStop(1, background.bottom)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size.width, size.height)
}
