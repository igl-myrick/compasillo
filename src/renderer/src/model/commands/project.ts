// Project-level commands: layout (D2), metadata (D18), Showcase settings (D19) and
// per-track hand colors.
import { HEX_COLOR, LAYOUT_RANGES } from '@shared/constants'
import { showcaseSchema } from '@shared/project-schema'
import { edit } from '../immer'
import type { Layout, ShowcaseSettings } from '../types'
import { invalid, type Command } from './types'

/** Shrinking is refused if any note would fall outside the new range. */
export const setLayout: Command<{ layout: Layout }> = (project, { layout }) => {
  const range = LAYOUT_RANGES[layout] as (typeof LAYOUT_RANGES)[Layout] | undefined
  if (!range) return invalid('Unknown layout')
  const outside = project.tracks.flatMap((t) =>
    t.notes.filter((n) => n.pitch < range.low || n.pitch > range.high).map((n) => n.id),
  )
  if (outside.length > 0) {
    return { ok: false, reason: 'out-of-range', noteIds: outside, newNoteIndexes: [] }
  }
  return edit(project, (draft) => {
    draft.layout = layout
  })
}

/**
 * Text is stored trimmed, as createProject stores it, so an edit that only adds
 * surrounding spaces changes nothing and makes no undo step. An empty composer or
 * arranger removes the field. The title can't be blank.
 */
export const setMetadata: Command<{ title?: string; composer?: string; arranger?: string }> = (
  project,
  args,
) => {
  const title = args.title?.trim()
  const composer = args.composer?.trim()
  const arranger = args.arranger?.trim()
  if (title === '') return invalid('The title cannot be empty')
  return edit(project, (draft) => {
    if (title !== undefined) draft.title = title
    if (composer !== undefined) {
      if (composer === '') delete draft.composer
      else draft.composer = composer
    }
    if (arranger !== undefined) {
      if (arranger === '') delete draft.arranger
      else draft.arranger = arranger
    }
  })
}

export const setShowcase: Command<Partial<ShowcaseSettings>> = (project, partial) => {
  const parsed = showcaseSchema.safeParse({ ...project.showcase, ...partial })
  if (!parsed.success) return invalid('Invalid Showcase settings')
  return edit(project, (draft) => {
    draft.showcase = parsed.data
  })
}

/** `null` removes the override; removing the last one removes `handColors`. */
export const setHandColor: Command<{
  trackId: string
  hand: 'left' | 'right' | 'unassigned'
  color: string | null
}> = (project, { trackId, hand, color }) => {
  const trackIndex = project.tracks.findIndex((t) => t.id === trackId)
  if (trackIndex < 0) return invalid(`Unknown track ${trackId}`)
  const normalized = color?.toLowerCase() ?? null
  if (normalized !== null && !HEX_COLOR.test(normalized)) {
    return invalid('Colors are #rrggbb')
  }
  return edit(project, (draft) => {
    const track = draft.tracks[trackIndex]
    if (!track) return
    if (normalized !== null) {
      track.handColors = { ...track.handColors, [hand]: normalized }
      return
    }
    if (!track.handColors) return
    const remaining = Object.fromEntries(
      Object.entries(track.handColors).filter(([h]) => h !== hand),
    )
    if (Object.keys(remaining).length === 0) delete track.handColors
    else track.handColors = remaining
  })
}

/** Back to the app's default colors, for every hand in one undo step. */
export const resetHandColors: Command<{ trackId: string }> = (project, { trackId }) => {
  const trackIndex = project.tracks.findIndex((t) => t.id === trackId)
  if (trackIndex < 0) return invalid(`Unknown track ${trackId}`)
  return edit(project, (draft) => {
    const track = draft.tracks[trackIndex]
    if (track?.handColors) delete track.handColors
  })
}
