import type { DrawContext } from '../renderer'
import type { Theme } from '../tokens'
import type { Orientation } from '../transform'

/** The gradient runs along the time axis: away from the keyboard in both views. */
export const drawBackground = (
  ctx: DrawContext,
  colors: Theme['colors'],
  orientation: Orientation,
  size: { width: number; height: number },
): void => {
  const gradient =
    orientation === 'falling'
      ? ctx.createLinearGradient(0, 0, 0, size.height)
      : ctx.createLinearGradient(0, 0, size.width, 0)
  gradient.addColorStop(0, colors['bg.gradientTop'])
  gradient.addColorStop(1, colors['bg.gradientBottom'])
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size.width, size.height)
}
