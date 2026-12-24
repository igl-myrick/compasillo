import { describe, expect, it } from 'vitest'
import { createProject } from './factory'
import { sequentialIds } from './ids'
import { migrate, MissingMigrationError } from './migrations'
import { loadProject, serializeProject, type LoadErrorCode } from './persistence'
import type { Note, Project } from './types'

const baseProject = (): Project => {
  const p = createProject({ title: 'Base' }, sequentialIds('t'))
  p.meterChanges.push({ tick: 1920, numerator: 8, denominator: 8, groups: [3, 3, 2] })
  p.tracks[0]?.notes.push(
    { id: 'n1', pitch: 60, startTick: 0, durationTicks: 480, velocity: 80, hand: 'right' },
    { id: 'n2', pitch: 48, startTick: 480, durationTicks: 960, velocity: 64, hand: 'left' },
  )
  return p
}

const text = (p: unknown) => JSON.stringify(p, null, 2)

const mutate = (fn: (p: Project) => void) => {
  const p = baseProject()
  fn(p)
  return text(p)
}

const firstNote = (p: Project): Note => {
  const note = p.tracks[0]?.notes[0]
  if (!note) throw new Error('fixture')
  return note
}

describe('serializeProject', () => {
  it('writes 2-space JSON with a trailing newline, format and schemaVersion first', () => {
    const out = serializeProject(baseProject())
    expect(out.endsWith('}\n')).toBe(true)
    expect(out).not.toContain('\r')
    expect(out.startsWith('{\n  "format": "compasillo-project",\n  "schemaVersion": 1,')).toBe(true)
  })

  it('gives the same text whatever order the keys were built in', () => {
    const p = baseProject()
    const reordered = JSON.parse(
      JSON.stringify(p, (_key, value: unknown) =>
        value && typeof value === 'object' && !Array.isArray(value)
          ? Object.fromEntries(Object.entries(value).reverse())
          : value,
      ),
    ) as Project
    expect(Object.keys(reordered)[0]).not.toBe('format')
    expect(serializeProject(reordered)).toBe(serializeProject(p))
  })
})

describe('loadProject: byte-order mark', () => {
  it('opens a project that a text editor saved with one', () => {
    const text = serializeProject(createProject({ title: 'Marked' }, sequentialIds('b')))
    expect(loadProject(`\uFEFF${text}`)).toEqual(loadProject(text))
    expect(loadProject(text).ok).toBe(true)
  })
})

describe('loadProject: hostile input never throws', () => {
  it.each<[string, string, LoadErrorCode]>([
    ['empty file', '', 'not-json'],
    ['truncated JSON', '{"format":', 'not-json'],
    ['a NaN literal', '{"a": NaN}', 'not-json'],
    ['a JSON array', '[]', 'wrong-format'],
    ['null', 'null', 'wrong-format'],
    ['a number', '42', 'wrong-format'],
    ['another format', '{"format":"something-else","schemaVersion":1}', 'wrong-format'],
    ['a newer version', text({ ...baseProject(), schemaVersion: 2 }), 'newer-version'],
    ['a missing version', text({ ...baseProject(), schemaVersion: undefined }), 'invalid'],
    ['a fractional version', text({ ...baseProject(), schemaVersion: 1.5 }), 'invalid'],
    ['a fractional tick', mutate((p) => (firstNote(p).startTick = 1.5)), 'invalid'],
    ['a negative duration', mutate((p) => (firstNote(p).durationTicks = -5)), 'invalid'],
    [
      'an infinite tick',
      text(baseProject()).replace('"startTick": 0', '"startTick": 1e400'),
      'invalid',
    ],
    [
      'groups that do not sum',
      mutate((p) => {
        const m = p.meterChanges[1]
        if (m) Object.assign(m, { numerator: 7, groups: [3, 3] })
      }),
      'invalid',
    ],
    [
      'note IDs shared across tracks',
      mutate((p) => {
        p.tracks.push({ id: 't2', name: 'Two', notes: [{ ...firstNote(p), pitch: 72 }] })
      }),
      'broken-invariant',
    ],
    ['a pitch outside the layout', mutate((p) => (firstNote(p).pitch = 10)), 'broken-invariant'],
  ])('%s', (_name, input, code) => {
    const result = loadProject(input)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe(code)
  })

  it('reports Zod issues as details', () => {
    const result = loadProject(mutate((p) => (firstNote(p).startTick = 1.5)))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.details.join('\n')).toContain('startTick')
  })
})

describe('migrations', () => {
  const raw = { format: 'compasillo-project', schemaVersion: 1 }
  const toV2 = (r: Record<string, unknown>) => ({ ...r, schemaVersion: 2, extra: true })

  it('runs each step up to the target version', () => {
    expect(migrate(raw, 1, new Map([[1, toV2]]), 2)).toEqual({
      ...raw,
      schemaVersion: 2,
      extra: true,
    })
  })
  it('throws on a gap', () => {
    expect(() => migrate(raw, 1, new Map(), 2)).toThrow(MissingMigrationError)
  })
  it('does nothing when already current', () => {
    expect(migrate(raw, 1, new Map(), 1)).toBe(raw)
  })
})

describe('round trip', () => {
  it('a new project saves and reloads equal', () => {
    const original = createProject({}, sequentialIds('t'))
    expect(loadProject(serializeProject(original))).toEqual({
      ok: true,
      project: original,
      repairs: [],
      needsSave: false,
    })
  })
  it('a project with notes and markers saves and reloads equal', () => {
    const original = baseProject()
    const result = loadProject(serializeProject(original))
    expect(result.ok && result.project).toEqual(original)
  })
})

describe('the length cap on load', () => {
  it('rejects a file with a note past MAX_TICK as invalid', () => {
    const input = mutate((p) => (firstNote(p).startTick = 2 ** 28))
    const result = loadProject(input)
    expect(result.ok ? 'ok' : result.error.code).toBe('invalid')
  })
})
