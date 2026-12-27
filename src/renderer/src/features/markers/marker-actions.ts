// What the tab popup and Edit › Add Change act on. Edits go through performEdit, so
// each is one undo step, and a refusal (measure 1's markers) changes nothing.
import { removeKeyChange, removeMeterChange, removeTempoChange } from '../../model/commands/markers'
import type { CommandResult } from '../../model/commands/types'
import { measureStartsInRange, positionAt } from '../../model/time/meter'
import type { KeyChange, MeterChange, Project, TempoChange } from '../../model/types'
import { tabRect } from '../../render/markers'
import { visibleTickRange, type Rect, type ViewParams } from '../../render/transform'
import { viewParams, type CanvasLayout } from '../../render/viewport'
import { performEdit, targetTick } from '../../state/editing'
import { stopFollowing } from '../../state/follow'
import { useProjectStore } from '../../state/project-store'
import { useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import { tabHover } from './hover-close'

export type MarkerKind = 'tempo' | 'meter' | 'key'

export const MARKER_KINDS: readonly MarkerKind[] = ['tempo', 'meter', 'key']

export const changesAt = (
  project: Project,
  tick: number,
): { tempo?: TempoChange; meter?: MeterChange; key?: KeyChange } => {
  const tempo = project.tempoChanges.find((t) => t.tick === tick)
  const meter = project.meterChanges.find((m) => m.tick === tick)
  const key = project.keyChanges.find((k) => k.tick === tick)
  return { ...(tempo && { tempo }), ...(meter && { meter }), ...(key && { key }) }
}

const REMOVE = {
  tempo: removeTempoChange,
  meter: removeMeterChange,
  key: removeKeyChange,
} as const

export const removeMarker = (kind: MarkerKind, tick: number): CommandResult =>
  performEdit(REMOVE[kind], { tick })

/** The measure of `target` (editing's targetTick), else the first measure whose downbeat is on screen. */
export const addChangeTarget = (
  project: Project,
  target: number | null,
  view: ViewParams,
): { measure: number; tick: number } => {
  const meters = project.meterChanges
  if (target !== null) {
    const at = positionAt(meters, Math.max(0, target))
    return { measure: at.measure, tick: at.measureStartTick }
  }
  const range = visibleTickRange(view)
  const first = measureStartsInRange(meters, Math.max(0, range.from), range.to)[0]
  const at = positionAt(meters, first ?? Math.max(0, range.from))
  return { measure: at.measure, tick: at.measureStartTick }
}

/** A note-area rect in the stage's CSS px, where popovers are placed. */
export const inStage = (layout: CanvasLayout, r: Rect): Rect => ({
  ...r,
  x: r.x + layout.noteArea.x,
  y: r.y + layout.noteArea.y,
})

/** Edit › Add Tempo / Meter / Key Change…: the tab popup at addChangeTarget, scrolled into view. */
export const openAddChange = (): void => {
  const project = useProjectStore.getState().project
  // The popup is placed once, so the view must hold still under it.
  stopFollowing()
  const before = useViewStore.getState()
  if (!project || !before.canvasLayout) return
  const target = addChangeTarget(project, targetTick(), viewParams(before, before.canvasLayout))
  before.revealTick(target.tick)
  const after = useViewStore.getState()
  const layout = after.canvasLayout ?? before.canvasLayout
  tabHover.disarm()
  useUiStore.getState().openMarkerPopover({
    kind: 'tab',
    ...target,
    anchor: inStage(layout, tabRect(viewParams(after, layout), target.tick)),
  })
}
