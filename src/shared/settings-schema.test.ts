import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  RECENT_LIMIT,
  parseSettings,
  settingsPatchSchema,
} from './settings-schema'

const entry = (n: number) => ({
  path: `/music/song-${n}.cmps`,
  title: `Song ${n}`,
  openedAt: new Date(Date.UTC(2026, 0, n)).toISOString(),
})

// Review Focus 4: a damaged settings file never stops the app; each field falls back alone.
describe('parseSettings', () => {
  it('anything that is not an object gives the defaults', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('x')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('an invalid field falls back on its own', () => {
    const parsed = parseSettings({ grid: 'banana', snap: false })
    expect(parsed.grid).toBe('eighth')
    expect(parsed.snap).toBe(false)
    expect(parsed.auditionNotes).toBe(true)
  })

  it('an invalid recent list is empty', () => {
    expect(parseSettings({ recent: 'nope' }).recent).toEqual([])
  })

  it('drops invalid recent entries, not the whole list', () => {
    expect(parseSettings({ recent: [entry(1), { path: 3 }] }).recent).toEqual([entry(1)])
  })

  it('keeps at most the limit of recent entries', () => {
    const recent = Array.from({ length: 12 }, (_, i) => entry(i + 1))
    expect(parseSettings({ recent }).recent).toEqual(recent.slice(0, RECENT_LIMIT))
    expect(RECENT_LIMIT).toBe(10)
  })

  it('auto-play in Showcase is off unless it is really on', () => {
    expect(parseSettings({ snap: false }).showcaseAutoplay).toBe(false)
    const parsed = parseSettings({ snap: false, showcaseAutoplay: 'yes' })
    expect(parsed.showcaseAutoplay).toBe(false)
    expect(parsed.snap).toBe(false)
    expect(parseSettings({ showcaseAutoplay: true }).showcaseAutoplay).toBe(true)
  })

  it('keeps a valid soundfont path and unknown fields are ignored', () => {
    const parsed = parseSettings({ soundfontPath: '/sf/piano.sf2', extra: 1 })
    expect(parsed.soundfontPath).toBe('/sf/piano.sf2')
    expect(parsed).not.toHaveProperty('extra')
  })
})

describe('settingsPatchSchema', () => {
  it('accepts the editable fields and rejects anything else', () => {
    expect(settingsPatchSchema.safeParse({ grid: 'quarter', snap: false }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ grid: 'banana' }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ recent: [] }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ soundfontPath: '/x.sf2' }).success).toBe(false)
  })

  it('drops fields sent as undefined, so a patch never clears a setting', () => {
    const patch = settingsPatchSchema.parse({ grid: undefined, snap: false })
    expect(patch).toEqual({ snap: false })
    expect(Object.keys(patch)).toEqual(['snap'])
  })
})
