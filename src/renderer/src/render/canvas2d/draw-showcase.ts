// A Showcase frame (UI_SPEC §9). It depends only on the project and the position, never
// on earlier frames (D20), so seeking and pausing always show the right picture.
import type { DrawContext, ShowcaseFrame } from '../renderer'
import type { ViewParams } from '../transform'
import { viewParams } from '../viewport'
import { drawBackground } from './draw-background'
import { drawKeyboard } from './draw-keyboard'

/** The falling view with the playhead at the keyboard and one fall time on screen. */
const showcaseView = ({ layout, tick, timeline }: ShowcaseFrame): ViewParams =>
  viewParams(
    {
      orientation: 'falling',
      pxPerTick: layout.noteArea.height / timeline.fallTicks,
      scrollTick: tick,
      pitchScrollPx: 0,
    },
    layout,
  )

export const drawShowcaseFrame = (ctx: DrawContext, frame: ShowcaseFrame): void => {
  const { layout, theme } = frame
  const area = layout.noteArea
  const view = showcaseView(frame)
  ctx.save()
  ctx.beginPath()
  ctx.rect(area.x, area.y, area.width, area.height)
  ctx.clip()
  ctx.translate(area.x, area.y)
  drawBackground(ctx, theme.colors, 'falling', area)
  ctx.restore()
  drawKeyboard(ctx, view, layout, theme.colors)
}
