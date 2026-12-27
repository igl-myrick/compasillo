import { describe, expect, it } from 'vitest'
import { LAYOUT_RANGES } from '@shared/constants'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note, Project } from '../../model/types'
import { EMPTY_OVERLAY, type EditorOverlay } from '../overlay'
import type { FrameInput } from '../renderer'
import { createRecordingContext, type RecordedCall } from '../testing/recording-context'
import { buildTheme } from '../tokens'
import { noteRect } from '../transform'
import { layoutCanvas, viewParams } from '../viewport'
import { drawNotes } from './draw-notes'

const note = (over: Partial<Note> & Pick<Note, 'id' | 'pitch'>): Note => ({
  startTick: 0,
  durationTicks: 480,
  velocity: 80,
  hand: 'right',
  ...over,
})

const withNotes = (notes: Note[]): Project => {
  const base = createProject({}, sequentialIds('t'))
  return { ...base, tracks: base.tracks.map((t, i) => (i === 0 ? { ...t, notes } : t)) }
}

const frameFor = (
  orientation: 'falling' | 'roll',
  project: Project,
  overlay: Partial<EditorOverlay> = {},
): FrameInput => {
  const layout = layoutCanvas(orientation, { width: 1040, height: 800 }, LAYOUT_RANGES[88])
  return {
    project,
    layout,
    grid: 'eighth',
    newNoteTicks: 240,
    handBars: false,
    playheadTick: null,
    theme: buildTheme(),
    overlay: { ...EMPTY_OVERLAY, ...overlay },
    view: viewParams({ orientation, pxPerTick: 0.1, scrollTick: 0, pitchScrollPx: 0 }, layout),
  }
}

type NoteFill = { color: unknown; rect: unknown[] }

/** Each fill() in a plain color, with the roundRect in effect when it ran; the sheen is left out. */
const fills = (calls: RecordedCall[]): NoteFill[] => {
  const out: NoteFill[] = []
  let color: unknown
  let rect: unknown[] = []
  for (const c of calls) {
    if (c.op === 'set:fillStyle') color = c.args[0]
    else if (c.op === 'roundRect') rect = c.args
    else if (c.op === 'fill' && typeof color === 'string') out.push({ color, rect })
  }
  return out
}

/** How many notes got the sheen: a fill in a gradient. */
const sheens = (calls: RecordedCall[]): number => {
  let style: unknown
  let count = 0
  for (const c of calls) {
    if (c.op === 'set:fillStyle') style = c.args[0]
    else if (c.op === 'fill' && typeof style === 'object') count++
  }
  return count
}

const draw = (frame: FrameInput): RecordedCall[] => {
  const ctx = createRecordingContext()
  drawNotes(ctx, frame)
  return ctx.calls
}

describe('drawNotes', () => {
  it('draws only visible notes, in the hand color', () => {
    const colors = buildTheme().colors
    const project = withNotes([
      note({ id: 'a', pitch: 60, hand: 'right' }),
      note({ id: 'b', pitch: 60, startTick: 1_000_000, hand: 'left' }),
    ])
    const out = fills(draw(frameFor('falling', project)))
    expect(out).toHaveLength(1)
    expect(out[0]?.color).toBe(colors['hand.right'])
  })

  it('fills a note on a black key with the darker shade of its hand color', () => {
    const colors = buildTheme().colors
    const out = fills(
      draw(
        frameFor(
          'falling',
          withNotes([note({ id: 'a', pitch: 61 }), note({ id: 'b', pitch: 60, startTick: 960 })]),
        ),
      ),
    )
    expect(out.map((f) => f.color)).toEqual([colors['hand.right'], colors['hand.right.black']])
  })

  it('draws black-key notes after white-key notes', () => {
    const colors = buildTheme().colors
    const project = withNotes([
      note({ id: 'black', pitch: 61, hand: 'left' }),
      note({ id: 'white', pitch: 60, hand: 'right' }),
    ])
    const out = fills(draw(frameFor('roll', project)))
    expect(out.map((f) => f.color)).toEqual([colors['hand.right'], colors['hand.left.black']])
  })

  it('outlines only selected notes with a 2px white stroke', () => {
    const project = withNotes([note({ id: 'a', pitch: 60 })])
    const plain = draw(frameFor('falling', project))
    expect(plain.some((c) => c.op === 'stroke')).toBe(false)
    const calls = draw(frameFor('falling', project, { selection: new Set(['a']) }))
    expect(calls.some((c) => c.op === 'stroke')).toBe(true)
    expect(calls).toContainEqual({ op: 'set:lineWidth', args: [2] })
    expect(calls).toContainEqual({ op: 'set:strokeStyle', args: ['#ffffff'] })
  })

  it('overlays the hovered note', () => {
    const project = withNotes([note({ id: 'a', pitch: 60 })])
    const out = fills(draw(frameFor('falling', project, { hoverId: 'a' })))
    expect(out.map((f) => f.color)).toEqual([
      buildTheme().colors['hand.right'],
      buildTheme().colors['note.hover'],
    ])
  })

  it('draws the box dashed', () => {
    const project = withNotes([])
    const calls = draw(
      frameFor('falling', project, { box: { x: 10, y: 10, width: -5, height: 8 } }),
    )
    const dash = calls.findIndex((c) => c.op === 'setLineDash')
    expect(dash).toBeGreaterThanOrEqual(0)
    expect((calls[dash]?.args[0] as number[]).length).toBeGreaterThan(0)
    expect(calls.slice(dash).some((c) => c.op === 'strokeRect')).toBe(true)
  })

  it('draws the insertion cell at the new-note length', () => {
    const frame = { ...frameFor('roll', withNotes([]), { insertion: { tick: 480, pitch: 60 } }) }
    frame.newNoteTicks = 720
    const cell = noteRect(frame.view, { startTick: 480, durationTicks: 720, pitch: 60 })
    const rect = draw(frame).find((c) => c.op === 'roundRect')
    expect(rect?.args.slice(0, 4)).toEqual([cell.x, cell.y, cell.width, cell.height])
  })

  it.each(['falling', 'roll'] as const)(
    'draws only the insertion cell in %s view',
    (orientation) => {
      const project = withNotes([])
      const calls = draw(frameFor(orientation, project, { insertion: { tick: 480, pitch: 60 } }))
      expect(calls.some((c) => c.op === 'roundRect')).toBe(true)
      expect(calls).toContainEqual({ op: 'set:strokeStyle', args: [buildTheme().colors.insertion] })
      expect(calls.filter((c) => c.op === 'stroke')).toHaveLength(1)
    },
  )

  it.each(['falling', 'roll'] as const)('places notes with noteRect in %s view', (orientation) => {
    const n = note({ id: 'a', pitch: 64, startTick: 240 })
    const frame = frameFor(orientation, withNotes([n]))
    const r = noteRect(frame.view, n)
    const [out] = fills(draw(frame))
    expect(out?.rect.slice(0, 4)).toEqual([r.x, r.y, r.width, r.height])
  })

  describe('move and resize previews', () => {
    const colors = buildTheme().colors
    const ghost = { id: 'a', pitch: 62, startTick: 960, durationTicks: 480, hand: 'right' as const }

    it('draws a refused preview in danger at 60%, outlines hit notes and dashes the originals', () => {
      const project = withNotes([
        note({ id: 'a', pitch: 60 }),
        note({ id: 'b', pitch: 62, startTick: 960 }),
      ])
      const frame = frameFor('falling', project, {
        preview: { notes: [ghost], refused: true, hitIds: new Set(['b']) },
      })
      const calls = draw(frame)
      const fillAt = calls.findIndex((c) => c.op === 'set:fillStyle' && c.args[0] === colors.danger)
      expect(fillAt).toBeGreaterThanOrEqual(0)
      expect(calls.slice(fillAt)).toContainEqual({ op: 'set:globalAlpha', args: [0.6] })
      expect(calls.slice(fillAt).some((c) => c.op === 'fill')).toBe(true)
      // The hit note: a 2px danger stroke around its own rect.
      const hit = noteRect(frame.view, note({ id: 'b', pitch: 62, startTick: 960 }))
      const strokeAt = calls.findIndex(
        (c) => c.op === 'set:strokeStyle' && c.args[0] === colors.danger,
      )
      expect(strokeAt).toBeGreaterThanOrEqual(0)
      expect(calls.slice(strokeAt)).toContainEqual({ op: 'set:lineWidth', args: [2] })
      const rounds = calls.filter((c) => c.op === 'roundRect').map((c) => c.args.slice(0, 4))
      const inset = (r: { x: number; y: number; width: number; height: number }) => [
        r.x + 1,
        r.y + 1,
        r.width - 2,
        r.height - 2,
      ]
      expect(rounds).toContainEqual(inset(hit))
      // The original returns: a dashed outline at its position.
      const original = noteRect(frame.view, note({ id: 'a', pitch: 60 }))
      expect(rounds).toContainEqual([original.x, original.y, original.width, original.height])
      expect(calls.some((c) => c.op === 'setLineDash' && (c.args[0] as number[]).length > 0)).toBe(
        true,
      )
    })

    it('skips a ghost above the keyboard and still draws the in-range one', () => {
      const project = withNotes([note({ id: 'a', pitch: 60 }), note({ id: 'c', pitch: 100 })])
      const frame = frameFor('falling', project)
      const above = { ...ghost, id: 'c', pitch: frame.view.pitch.high + 3 }
      const refused = frameFor('falling', project, {
        preview: { notes: [ghost, above], refused: true, hitIds: new Set() },
      })
      const danger = fills(draw(refused)).filter((f) => f.color === colors.danger)
      expect(danger).toHaveLength(1)
      const r = noteRect(refused.view, ghost)
      expect(danger[0]?.rect.slice(0, 4)).toEqual([r.x, r.y, r.width, r.height])
    })

    it('draws an accepted preview only at the preview rect', () => {
      const project = withNotes([note({ id: 'a', pitch: 60 })])
      const frame = frameFor('roll', project, {
        preview: { notes: [ghost], refused: false, hitIds: new Set() },
      })
      const out = fills(draw(frame))
      const r = noteRect(frame.view, ghost)
      expect(out).toHaveLength(1)
      expect(out[0]?.rect.slice(0, 4)).toEqual([r.x, r.y, r.width, r.height])
      expect(out[0]?.color).toBe(colors['hand.right'])
    })

    it('draws nothing for a refusal’s notes that are off screen', () => {
      const project = withNotes([
        note({ id: 'a', pitch: 60, startTick: 60000 }),
        note({ id: 'b', pitch: 62, startTick: 50000 }),
      ])
      const far = { ...ghost, startTick: 50000 }
      const refused = draw(
        frameFor('falling', project, {
          preview: { notes: [far], refused: true, hitIds: new Set(['b']) },
        }),
      )
      expect(refused.filter((c) => c.op === 'roundRect')).toEqual([])
      const flashing = draw(
        frameFor('falling', project, {
          flash: { ids: new Set(['a', 'b']), until: performance.now() + 5000 },
        }),
      )
      expect(flashing.filter((c) => c.op === 'roundRect')).toEqual([])
    })

    it('outlines flashed notes in danger until the flash ends', () => {
      const project = withNotes([note({ id: 'a', pitch: 60 })])
      const live = draw(
        frameFor('falling', project, {
          flash: { ids: new Set(['a']), until: performance.now() + 5000 },
        }),
      )
      expect(live).toContainEqual({ op: 'set:strokeStyle', args: [colors.danger] })
      const over = draw(
        frameFor('falling', project, {
          flash: { ids: new Set(['a']), until: performance.now() - 1 },
        }),
      )
      expect(over.some((c) => c.op === 'stroke')).toBe(false)
    })
  })
})

describe('the conflict mark', () => {
  const colors = buildTheme().colors

  /** Each stroke() with the color, width and roundRect in effect when it ran. */
  const strokes = (calls: RecordedCall[]) => {
    const out: { color: unknown; width: number; rect: number[] }[] = []
    let color: unknown
    let width = 1
    let rect: number[] = []
    for (const c of calls) {
      if (c.op === 'set:strokeStyle') color = c.args[0]
      else if (c.op === 'set:lineWidth') width = c.args[0] as number
      else if (c.op === 'roundRect') rect = c.args.slice(0, 4) as number[]
      else if (c.op === 'stroke') out.push({ color, width, rect })
    }
    return out
  }
  const ringAt = (r: { x: number; y: number; width: number; height: number }, inset: number) => [
    r.x + inset,
    r.y + inset,
    r.width - 2 * inset,
    r.height - 2 * inset,
  ]

  // Color alone can't mark a note of the same red, so a dark line runs inside the red one.
  it.each(['falling', 'roll'] as const)(
    'has a dark line inside the red one (%s)',
    (orientation) => {
      const hit = note({ id: 'b', pitch: 62, startTick: 960 })
      const moved = { ...note({ id: 'a', pitch: 62 }), startTick: 1200 }
      const project = withNotes([note({ id: 'a', pitch: 60 }), hit])
      const dragging = frameFor(orientation, project, {
        preview: { notes: [moved], refused: true, hitIds: new Set(['b']) },
      })
      const flashing = frameFor(orientation, project, {
        flash: { ids: new Set(['b']), until: performance.now() + 5000 },
      })
      // The note it would hit, the dragged note, and a note flashed after a refused paste.
      for (const [frame, n] of [
        [dragging, hit],
        [dragging, moved],
        [flashing, hit],
      ] as const) {
        const r = noteRect(frame.view, n)
        const out = strokes(draw(frame))
        expect(out).toContainEqual({ color: colors.danger, width: 2, rect: ringAt(r, 1) })
        // Directly inside the red line: 2px, or half of what a narrow note has left.
        const width = Math.min(2, (Math.min(r.width, r.height) / 2 - 2) / 2)
        expect(width).toBeGreaterThan(1)
        expect(out).toContainEqual({
          color: colors['danger.gap'],
          width,
          rect: ringAt(r, 2 + width / 2),
        })
      }
    },
  )

  it('thins the dark line on a small note, so the note keeps some of its color', () => {
    const tiny = note({ id: 'a', pitch: 60, durationTicks: 80 })
    const frame = frameFor('roll', withNotes([tiny]), {
      flash: { ids: new Set(['a']), until: performance.now() + 5000 },
    })
    const r = noteRect(frame.view, tiny)
    const gap = strokes(draw(frame)).find((s) => s.color === colors['danger.gap'])
    if (!gap) throw new Error('no dark line')
    expect(gap.width).toBeLessThan(2)
    // What is left in the middle, inside both lines.
    expect(Math.min(r.width, r.height) - 2 * (2 + gap.width)).toBeGreaterThan(0)
  })
})

describe('split preview', () => {
  it('draws selected notes in the hand they would get, and the split line', () => {
    const colors = buildTheme().colors
    const project = withNotes([
      note({ id: 'sel', pitch: 55, hand: 'right' }),
      note({ id: 'other', pitch: 55, startTick: 960, hand: 'right' }),
      note({ id: 'high', pitch: 64, hand: 'left' }),
    ])
    const frame = frameFor('falling', project, {
      selection: new Set(['sel', 'high']),
      split: { pitch: 60 },
    })
    const calls = draw(frame)
    const colorOf = (id: string) => {
      const n = project.tracks[0]?.notes.find((x) => x.id === id)
      if (!n) throw new Error(id)
      const r = noteRect(frame.view, n)
      return fills(calls).find((f) => f.rect[0] === r.x && f.rect[1] === r.y)?.color
    }
    expect(colorOf('sel')).toBe(colors['hand.left'])
    expect(colorOf('other')).toBe(colors['hand.right'])
    expect(colorOf('high')).toBe(colors['hand.right'])
    // The line at the low edge of the split pitch's lane.
    const x = noteRect(frame.view, { pitch: 60, startTick: 0, durationTicks: 1 }).x
    const strokes = calls.filter((c) => c.op === 'moveTo').map((c) => c.args)
    expect(strokes).toContainEqual([x, 0])
  })

  it('draws nothing extra without a split', () => {
    const project = withNotes([note({ id: 'a', pitch: 55 })])
    const calls = draw(frameFor('falling', project, { selection: new Set(['a']) }))
    expect(calls.filter((c) => c.op === 'moveTo')).toEqual([])
  })
})

describe.each(['falling', 'roll'] as const)('hand side bars (%s)', (orientation) => {
  const colors = buildTheme().colors
  // A white key, a long note: wide enough in both views.
  const long = (id: string, hand: Note['hand']) =>
    note({ id, pitch: 60, durationTicks: 1920, startTick: id === 'b' ? 2400 : 0, hand })

  /** Fills drawn at the bar's alpha: the bars, with their colors and rounded rects. */
  const bars = (calls: RecordedCall[]) => {
    const out: { color: unknown; rect: unknown[] }[] = []
    let color: unknown
    let alpha: unknown = 1
    let rect: unknown[] = []
    for (const c of calls) {
      if (c.op === 'set:fillStyle') color = c.args[0]
      else if (c.op === 'set:globalAlpha') alpha = c.args[0]
      else if (c.op === 'roundRect') rect = c.args
      else if (c.op === 'fill' && alpha === 0.85) out.push({ color, rect })
    }
    return out
  }
  // Inside the note, like the mockup: 2px in from the side, 3px in from each end.
  const leftBar = (r: { x: number; y: number; height: number }) => [
    r.x + 2,
    r.y + 3,
    3,
    r.height - 6,
    1.5,
  ]
  const rightBar = (r: { x: number; y: number; width: number; height: number }) => [
    r.x + r.width - 5,
    r.y + 3,
    3,
    r.height - 6,
    1.5,
  ]

  it('draws a 3px rounded ink bar inside the left side for left, the right side for right', () => {
    const project = withNotes([long('a', 'left'), long('b', 'right')])
    const frame = { ...frameFor(orientation, project), handBars: true }
    const [a, b] = project.tracks[0]?.notes ?? []
    if (!a || !b) throw new Error('notes')
    const ra = noteRect(frame.view, a)
    const rb = noteRect(frame.view, b)
    expect(ra.width).toBeGreaterThanOrEqual(10)
    expect(bars(draw(frame))).toEqual([
      { color: colors['hand.left.ink'], rect: leftBar(ra) },
      { color: colors['hand.right.ink'], rect: rightBar(rb) },
    ])
  })

  it('no bar for unassigned notes, or with the setting off', () => {
    const project = withNotes([long('a', null), long('b', 'right')])
    expect(bars(draw({ ...frameFor(orientation, project), handBars: true }))).toHaveLength(1)
    expect(bars(draw({ ...frameFor(orientation, project), handBars: false }))).toEqual([])
  })

  it('no bar on a note narrower than 10px', () => {
    // Falling: a narrow window makes every key lane narrow.
    const base = frameFor(orientation, withNotes([]))
    const layout = layoutCanvas(orientation, { width: 400, height: 800 }, LAYOUT_RANGES[88])
    const frame =
      orientation === 'falling'
        ? {
            ...base,
            layout,
            view: viewParams(
              { orientation, pxPerTick: 0.1, scrollTick: 0, pitchScrollPx: 0 },
              layout,
            ),
            handBars: true,
          }
        : { ...base, handBars: true }
    // Narrow on screen: a short note in the roll, a zoomed-out lane when falling.
    const narrow =
      orientation === 'roll'
        ? note({ id: 'n', pitch: 60, durationTicks: 80, hand: 'left' })
        : note({ id: 'n', pitch: 61, hand: 'left' })
    const r = noteRect(frame.view, narrow)
    expect(r.width).toBeLessThan(10)
    const project = withNotes([narrow])
    expect(bars(draw({ ...frame, project }))).toEqual([])
  })

  it('drag previews get the bar too', () => {
    const project = withNotes([long('a', 'left')])
    const ghost = { id: 'a', pitch: 62, startTick: 0, durationTicks: 1920, hand: 'left' as const }
    const frame = {
      ...frameFor(orientation, project, {
        preview: { notes: [ghost], refused: false, hitIds: new Set<string>() },
      }),
      handBars: true,
    }
    const r = noteRect(frame.view, ghost)
    expect(bars(draw(frame))).toContainEqual({
      color: colors['hand.left.ink'],
      rect: leftBar(r),
    })
  })
})

describe('hand side bars and hover', () => {
  it('the hover brighten still covers the whole note', () => {
    const project = withNotes([note({ id: 'a', pitch: 60, durationTicks: 1920, hand: 'left' })])
    const frame = { ...frameFor('falling', project, { hoverId: 'a' }), handBars: true }
    const a = project.tracks[0]?.notes[0]
    if (!a) throw new Error('note')
    const r = noteRect(frame.view, a)
    const hover = fills(draw(frame)).find((f) => f.color === buildTheme().colors['note.hover'])
    expect(hover?.rect.slice(0, 4)).toEqual([r.x, r.y, r.width, r.height])
  })
})

describe('the sheen', () => {
  const project = withNotes([
    note({ id: 'a', pitch: 60 }),
    note({ id: 'b', pitch: 64, durationTicks: 960 }),
  ])

  it.each(['falling', 'roll'] as const)('is on every note in %s, from one gradient', (view) => {
    const calls = draw(frameFor(view, project))
    expect(sheens(calls)).toBe(2)
    expect(calls.filter((c) => c.op === 'createLinearGradient')).toHaveLength(1)
    expect(calls.filter((c) => c.op === 'addColorStop').map((c) => c.args)).toEqual([
      [0, 'rgba(255,255,255,.18)'],
      [0.5, 'rgba(255,255,255,0)'],
    ])
  })

  it('isn’t on a refused preview', () => {
    const preview = {
      notes: [note({ id: 'a', pitch: 62 })],
      refused: true,
      hitIds: new Set<string>(),
    }
    // Only the other note's.
    expect(sheens(draw(frameFor('falling', project, { preview })))).toBe(1)
  })
})
