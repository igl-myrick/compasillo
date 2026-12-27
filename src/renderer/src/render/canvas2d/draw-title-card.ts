// Showcase's title card (UI_SPEC §9): centered above the keyboard, sized for a
// 1080px-high window and scaled with it.
import type { Project } from '../../model/types'
import type { DrawContext, ShowcaseFrame } from '../renderer'
import { FONT_FAMILY, type ColorToken } from '../tokens'

/** `y` is a text line's baseline, or the rule's top. */
export type CardLine =
  | { text: string; font: string; y: number; color: ColorToken }
  | { rule: true; y: number; width: number }

type CardSize = {
  width: number
  /** The window's, which sets the scale. */
  height: number
  /** What the keyboard leaves free. */
  areaHeight: number
}
type Measure = (text: string, font: string) => number

const DESIGN_HEIGHT = 1080
const TITLE = { px: 72, weight: 800 }
const COMPOSER = { px: 28, weight: 500 }
const ARRANGER = { px: 24, weight: 500 }
const RULE = { width: 44, height: 2, above: 26, below: 26 }
const CREDIT_GAP = 12
const MAX_WIDTH = 0.8
const MIN_SHRINK = 0.5
const TITLE_LINES = 3
/** Of the text's size: a line's height, and its baseline from the top. */
const LINE_HEIGHT = 1.2
const BASELINE = 0.92

const ELLIPSIS = '…'

// By what a reader sees as one character, so an accent or emoji is never split.
const segmenter = new Intl.Segmenter()
const characters = (text: string): string[] => Array.from(segmenter.segment(text), (s) => s.segment)

/** The most characters from the start that fit, with `suffix` after them. */
const longestFit = (chars: string[], fits: (text: string) => boolean, suffix = ''): number => {
  let lo = 0
  let hi = chars.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (fits(chars.slice(0, mid).join('').trimEnd() + suffix)) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** At word breaks, or inside a word too long for a line; cut with … after `maxLines`. */
const wrap = (text: string, maxLines: number, fits: (text: string) => boolean): string[] => {
  const lines: string[] = []
  let rest = text
  while (rest !== '') {
    if (fits(rest)) return [...lines, rest]
    const chars = characters(rest)
    if (lines.length === maxLines - 1) {
      const kept = chars.slice(0, longestFit(chars, fits, ELLIPSIS)).join('')
      return [...lines, kept.trimEnd() + ELLIPSIS]
    }
    // At least one character, so a tiny window can't loop forever.
    const count = Math.max(1, longestFit(chars, fits))
    // A space just past the last character that fits is a word break too.
    const space = chars.slice(0, count + 1).lastIndexOf(' ')
    const end = space > 0 ? space : count
    lines.push(chars.slice(0, end).join('').trimEnd())
    rest = chars.slice(end).join('').trimStart()
  }
  return lines
}

type Block = { lines: string[]; font: string; px: number }

const fitText = (
  raw: string,
  style: { px: number; weight: number },
  scale: number,
  maxLines: number,
  maxWidth: number,
  measure: Measure,
): Block => {
  const text = raw.trim().replace(/\s+/g, ' ')
  const full = style.px * scale
  const fontAt = (px: number): string => `${String(style.weight)} ${String(px)}px ${FONT_FAMILY}`
  const width = measure(text, fontAt(full))
  // A hair under, since text doesn't scale perfectly evenly.
  const shrink = width <= maxWidth ? 1 : (maxWidth / width) * 0.995
  const px = full * Math.max(MIN_SHRINK, shrink)
  const font = fontAt(px)
  return { lines: wrap(text, maxLines, (t) => measure(t, font) <= maxWidth), font, px }
}

export const planTitleCard = (project: Project, size: CardSize, measure: Measure): CardLine[] => {
  const scale = size.height / DESIGN_HEIGHT
  const maxWidth = size.width * MAX_WIDTH
  const lines: CardLine[] = []
  let y = 0
  const add = (block: Block, color: ColorToken): void => {
    for (const text of block.lines) {
      lines.push({ text, font: block.font, y: y + BASELINE * block.px, color })
      y += LINE_HEIGHT * block.px
    }
  }
  const fit = (text: string, style: typeof TITLE, maxLines = 1): Block =>
    fitText(text, style, scale, maxLines, maxWidth, measure)

  add(fit(project.title, TITLE, TITLE_LINES), 'text.primary')
  const composer = project.composer?.trim()
  const arranger = project.arranger?.trim()
  if (composer || arranger) {
    y += RULE.above * scale
    lines.push({ rule: true, y, width: RULE.width * scale })
    y += (RULE.height + RULE.below) * scale
  }
  if (composer) add(fit(composer, COMPOSER), 'text.primary')
  if (composer && arranger) y += CREDIT_GAP * scale
  if (arranger) add(fit(`arranged by ${arranger}`, ARRANGER), 'text.muted')

  const top = (size.areaHeight - y) / 2
  return lines.map((line) => ({ ...line, y: line.y + top }))
}

/** In note-area coordinates. */
export const drawTitleCard = (ctx: DrawContext, frame: ShowcaseFrame, opacity: number): void => {
  if (opacity <= 0) return
  const { project, layout, theme } = frame
  const { width, height: areaHeight } = layout.noteArea
  const height = areaHeight + layout.keyboard.height
  const lines = planTitleCard(project, { width, height, areaHeight }, (text, font) => {
    ctx.font = font
    return ctx.measureText(text).width
  })
  ctx.globalAlpha = opacity
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  for (const line of lines) {
    if ('rule' in line) {
      ctx.fillStyle = theme.colors.accent
      ctx.fillRect(
        (width - line.width) / 2,
        line.y,
        line.width,
        (RULE.height * height) / DESIGN_HEIGHT,
      )
    } else {
      ctx.fillStyle = theme.colors[line.color]
      ctx.font = line.font
      ctx.fillText(line.text, width / 2, line.y)
    }
  }
  ctx.globalAlpha = 1
}
