// Tempo, meter and key markers in the grid (UI_SPEC §6.4): what to draw in a tick
// range, and where it sits on screen. Geometry comes from the transform's screen
// points for a downbeat line, so nothing here knows which view is showing.
import { inForce } from '../model/time/changes'
import { PPQ } from '@shared/constants'
import { measureStartsInRange, positionAt } from '../model/time/meter'
import type { Meter, MeterChange, Project, TempoChange } from '../model/types'
import {
  displayTempo,
  formatKeyShort,
  formatMeter,
  splitAccidentals,
  type NoteValue,
} from './music-text'
import { noteRect, visibleTickRange, type Rect, type ViewParams } from './transform'

export type LabelPart = { text: string } | { glyph: 'sharp' | 'flat' } | { noteValue: NoteValue }
export type MarkerLabel = { tick: number; measure: number; parts: LabelPart[] }
export type MarkerPlan = {
  /** Every visible downbeat gets a tab. */
  tabs: { tick: number; measure: number }[]
  /** Downbeats that carry a tempo, meter or key change. */
  labels: MarkerLabel[]
  /** Imported tempo changes that aren't at a measure start (D6). */
  notches: TempoChange[]
}

export type MarkerTarget =
  { kind: 'tab' | 'label'; measure: number; tick: number } | { kind: 'notch'; tick: number }

/** The tab's size along and across its line (call). */
export const TAB_ALONG = 28
export const TAB_ACROSS = 4
/**
 * The step under the tab's far end (maintainer's design): how far it reaches past the
 * body, and the length of its flat foot. Its inner side is a 45° diagonal.
 */
const TAB_STEP = 3
const TAB_FOOT = 8
/** A tab cut by the area's edge (measure 1's) is still this easy to hit. */
const TAB_MIN_HIT = 8
/** From the tab's end to its label. */
const LABEL_GAP = 6
const NOTCH_SIZE = 8
/** A label's box across the line; its width is the drawn text's. */
export const LABEL_HEIGHT = 14

type Point = { x: number; y: number }
/** The visible part of a downbeat line; `from` is its end nearest the top-left corner. */
export type MarkerLine = { from: Point; to: Point }

const meterAt = (meters: readonly MeterChange[], tick: number): Meter => {
  const m = inForce(meters, tick)
  if (!m) throw new Error('A project always has a meter at tick 0')
  return m
}

/** One change's part of a label: '♩=88', '3/4' or 'C♯m'; empty when there is none. */
export const changeParts = (
  project: Project,
  tick: number,
  kind: 'tempo' | 'meter' | 'key',
): LabelPart[] => {
  if (kind === 'tempo') {
    const tempo = project.tempoChanges.find((t) => t.tick === tick)
    if (!tempo) return []
    const shown = displayTempo(tempo.bpm, meterAt(project.meterChanges, tick))
    return [{ noteValue: shown.unit }, { text: `=${String(shown.value)}` }]
  }
  if (kind === 'meter') {
    const meter = project.meterChanges.find((m) => m.tick === tick)
    return meter ? [{ text: formatMeter(meter) }] : []
  }
  const key = project.keyChanges.find((k) => k.tick === tick)
  return key ? splitAccidentals(formatKeyShort(key)) : []
}

/** Tempo, meter and key, comma-separated (UI_SPEC §6.4). */
export const labelParts = (project: Project, tick: number): LabelPart[] =>
  (['tempo', 'meter', 'key'] as const)
    .map((kind) => changeParts(project, tick, kind))
    .filter((g) => g.length > 0)
    .flatMap((g, i) => (i === 0 ? g : [{ text: ', ' }, ...g]))

/** What a mid-measure tempo's notch says on hover (UI_SPEC §6.4). */
export const notchParts = (project: Project, tick: number): LabelPart[] => [
  ...changeParts(project, tick, 'tempo'),
  { text: ', mid-measure' },
]

const NOTE_SYMBOLS: Record<NoteValue['glyph'], string> = {
  whole: '𝅝',
  half: '𝅗𝅥',
  quarter: '♩',
  eighth: '♪',
  sixteenth: '𝅘𝅥𝅯',
}

/** A label as plain text, for tests and accessibility: "♩.=60, 6/8, C♯m". */
export const labelText = (parts: readonly LabelPart[]): string =>
  parts
    .map((p) =>
      'text' in p
        ? p.text
        : 'glyph' in p
          ? p.glyph === 'sharp'
            ? '♯'
            : '♭'
          : NOTE_SYMBOLS[p.noteValue.glyph] + (p.noteValue.dotted ? '.' : ''),
    )
    .join('')

export const planMarkers = (project: Project, range: { from: number; to: number }): MarkerPlan => {
  const from = Math.max(0, range.from)
  const meters = project.meterChanges
  const plan: MarkerPlan = { tabs: [], labels: [], notches: [] }
  if (!(range.to > from) || meters.length === 0) return plan

  const starts = measureStartsInRange(meters, from, range.to)
  const first = starts[0]
  const firstMeasure = first === undefined ? 0 : positionAt(meters, first).measure
  const changed = new Set([
    ...project.tempoChanges.map((t) => t.tick),
    ...meters.map((m) => m.tick),
    ...project.keyChanges.map((k) => k.tick),
  ])
  starts.forEach((tick, i) => {
    const measure = firstMeasure + i
    plan.tabs.push({ tick, measure })
    if (changed.has(tick)) plan.labels.push({ tick, measure, parts: labelParts(project, tick) })
  })
  const startSet = new Set(starts)
  for (const t of project.tempoChanges) {
    if (t.tick >= from && t.tick < range.to && !startSet.has(t.tick)) plan.notches.push({ ...t })
  }
  return plan
}

const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })

export const markerLine = (view: ViewParams, tick: number): MarkerLine => {
  // Two points on the line, where it crosses the lowest and highest lanes.
  const a = center(noteRect(view, { startTick: tick, durationTicks: 0, pitch: view.pitch.low }))
  const b = center(noteRect(view, { startTick: tick, durationTicks: 0, pitch: view.pitch.high }))
  const { width, height } = view.viewport
  return a.y === b.y
    ? { from: { x: 0, y: a.y }, to: { x: width, y: a.y } }
    : { from: { x: a.x, y: 0 }, to: { x: a.x, y: height } }
}

/** Unit vector along the line, from its top-left end. */
export const lineDirection = (line: MarkerLine): Point => {
  const dx = line.to.x - line.from.x
  const dy = line.to.y - line.from.y
  const len = Math.hypot(dx, dy) || 1
  return { x: dx / len, y: dy / len }
}

/** Shifts a rect into the viewport, so a line on the edge (tick 0) keeps its whole tab and label. */
const inside = (view: ViewParams, r: Rect): Rect => {
  const { width, height } = view.viewport
  return {
    ...r,
    x: Math.max(0, Math.min(r.x, width - r.width)),
    y: Math.max(0, Math.min(r.y, height - r.height)),
  }
}

/** Unit vector across the line toward earlier ticks: down in falling, left in the roll. */
const towardEarlier = (view: ViewParams, tick: number, along: Point): Point => {
  const at = (t: number) =>
    center(noteRect(view, { startTick: t, durationTicks: 0, pitch: view.pitch.low }))
  const now = at(tick)
  const later = at(tick + PPQ)
  const normal = { x: -along.y, y: along.x }
  const toLater = (later.x - now.x) * normal.x + (later.y - now.y) * normal.y
  return toLater > 0 ? { x: -normal.x, y: -normal.y } : normal
}

const boundsOf = (points: readonly Point[]): Rect => {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

/**
 * The add tab's outline, clockwise from the line's top-left end: a body centered on
 * the line, then a step past its far end on the earlier side, with a diagonal inner side.
 * On a line at the edge (measure 1) only the body is shifted into the area; the step
 * stays past the edge, clipped, so the tab still meets its line (maintainer's call).
 */
export const tabOutline = (view: ViewParams, tick: number): Point[] => {
  const line = markerLine(view, tick)
  const d = lineDirection(line)
  const e = towardEarlier(view, tick, d)
  const h = TAB_ACROSS / 2
  const local: [number, number][] = [
    [0, -h],
    [TAB_ALONG, -h],
    [TAB_ALONG, h + TAB_STEP],
    [TAB_ALONG - TAB_FOOT, h + TAB_STEP],
    [TAB_ALONG - TAB_FOOT - TAB_STEP, h],
    [0, h],
  ]
  const points = local.map(([u, v]) => ({
    x: line.from.x + d.x * u + e.x * v,
    y: line.from.y + d.y * u + e.y * v,
  }))
  const body = boundsOf([points[0], points[1], points[5]].filter((p) => p !== undefined))
  const moved = inside(view, body)
  return points.map((p) => ({ x: p.x + moved.x - body.x, y: p.y + moved.y - body.y }))
}

/** Grows a span cut by [0, extent] to at least `min`, away from the edge that cut it. */
const visibleSpan = (start: number, size: number, extent: number): [number, number] => {
  const a = Math.max(0, start)
  const b = Math.min(extent, start + size)
  if (b - a >= TAB_MIN_HIT || (a > 0 && b < extent)) return [a, b - a]
  return b >= extent ? [b - TAB_MIN_HIT, TAB_MIN_HIT] : [a, TAB_MIN_HIT]
}

/** A rect starting at the line's top-left end, `along` long, centered across it. */
const rectAtStart = (view: ViewParams, tick: number, along: number, across: number): Rect => {
  const line = markerLine(view, tick)
  const d = lineDirection(line)
  const ax = Math.abs(d.x)
  const ay = Math.abs(d.y)
  return inside(view, {
    x: line.from.x - (ay * across) / 2,
    y: line.from.y - (ax * across) / 2,
    width: ax * along + ay * across,
    height: ay * along + ax * across,
  })
}

/**
 * The tab's area on screen, for hit-testing, the popup's anchor and the measure number:
 * its outline's box inside the area, and at least TAB_MIN_HIT across where the edge cuts it.
 */
export const tabRect = (view: ViewParams, tick: number): Rect => {
  const box = boundsOf(tabOutline(view, tick))
  const [x, width] = visibleSpan(box.x, box.width, view.viewport.width)
  const [y, height] = visibleSpan(box.y, box.height, view.viewport.height)
  return { x, y, width, height }
}

export const notchRect = (view: ViewParams, tick: number): Rect =>
  rectAtStart(view, tick, NOTCH_SIZE, NOTCH_SIZE)

/**
 * A label of `width` px, just past the tab and centered across the line: near the
 * line's start, notes cross it less often than mid-line (maintainer's call).
 */
export const labelRect = (view: ViewParams, tick: number, width: number): Rect => {
  const line = markerLine(view, tick)
  const d = lineDirection(line)
  const start = { x: line.from.x, y: line.from.y }
  const s = TAB_ALONG + LABEL_GAP
  const horizontal = d.y === 0
  return inside(view, {
    x: horizontal ? start.x + s : start.x - width / 2,
    y: horizontal ? start.y - LABEL_HEIGHT / 2 : start.y + s,
    width,
    height: LABEL_HEIGHT,
  })
}

const contains = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height

export const markerAt = (
  view: ViewParams,
  project: Project,
  x: number,
  y: number,
  measure: (label: MarkerLabel) => number,
): MarkerTarget | null => {
  const plan = planMarkers(project, visibleTickRange(view))
  for (const tab of plan.tabs) {
    if (contains(tabRect(view, tab.tick), x, y)) return { kind: 'tab', ...tab }
  }
  for (const notch of plan.notches) {
    if (contains(notchRect(view, notch.tick), x, y)) return { kind: 'notch', tick: notch.tick }
  }
  for (const label of plan.labels) {
    if (contains(labelRect(view, label.tick, measure(label)), x, y)) {
      return { kind: 'label', measure: label.measure, tick: label.tick }
    }
  }
  return null
}
