// The on-screen keyboard, in canvas coordinates.
import { planKeyboard } from '../keyboard-keys'
import { isBlackKey } from '../pitch-axis'
import type { DrawContext } from '../renderer'
import type { Theme } from '../tokens'
import type { ViewParams } from '../transform'
import type { CanvasLayout } from '../viewport'

export const drawKeyboard = (
  ctx: DrawContext,
  view: ViewParams,
  layout: CanvasLayout,
  colors: Theme['colors'],
  /** Pressed keys' colors, by pitch. */
  lit: ReadonlyMap<number, string>,
): void => {
  const kb = layout.keyboard
  const falling = view.orientation === 'falling'
  // The roll gives every pitch an equal row, so the white keys continue behind the
  // black ones: the whole keyboard starts white there.
  ctx.fillStyle = falling ? colors['key.frame'] : colors['key.white']
  ctx.fillRect(kb.x, kb.y, kb.width, kb.height)
  const keys = planKeyboard(view, layout)
  for (const k of keys) {
    if (k.black) continue
    ctx.fillStyle = lit.get(k.pitch) ?? colors['key.white']
    ctx.fillRect(k.rect.x, k.rect.y, k.rect.width, k.rect.height)
  }
  // 1px seams in the frame color where two white keys meet.
  ctx.fillStyle = colors['key.frame']
  for (const k of keys) {
    if (falling) {
      if (!k.black && k.rect.x > kb.x) ctx.fillRect(k.rect.x, k.rect.y, 1, k.rect.height)
    } else if (k.black) {
      // The white keys either side meet halfway across the black key's row.
      const y = Math.round(k.rect.y + k.rect.height / 2)
      ctx.fillRect(kb.x, y, kb.width - k.rect.width, 1)
    } else if (!isBlackKey(k.pitch + 1)) {
      ctx.fillRect(k.rect.x, k.rect.y, k.rect.width, 1)
    }
  }
  for (const k of keys) {
    if (!k.black) continue
    ctx.fillStyle = lit.get(k.pitch) ?? colors['key.black']
    ctx.fillRect(k.rect.x, k.rect.y, k.rect.width, k.rect.height)
  }
}
