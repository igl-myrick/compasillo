import { describe, expect, it } from 'vitest'
import { resetHandColors, setHandColor, setLayout, setMetadata, setShowcase } from './project'
import { ctx, expectOk, expectRefused, note, projectWith } from './test-helpers'

describe('setLayout', () => {
  it('refuses a layout that would leave notes outside, naming them', () => {
    const r = expectRefused(projectWith([note('low', 30, 0, 480), note('mid', 60, 0, 480)]), (p) =>
      setLayout(p, { layout: 61 }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'out-of-range', noteIds: ['low'], newNoteIndexes: [] })
  })
  it('changes the layout when every note fits', () => {
    const p = projectWith([note('mid', 60, 0, 480)])
    expect(expectOk(p, setLayout(p, { layout: 61 }, ctx())).layout).toBe(61)
  })
})

describe('setMetadata', () => {
  it('refuses a blank title', () => {
    expect(
      expectRefused(projectWith([]), (p) => setMetadata(p, { title: '  ' }, ctx())),
    ).toMatchObject({ reason: 'invalid' })
  })
  it('sets fields, and an empty composer removes the field', () => {
    const p = projectWith([])
    const set = expectOk(p, setMetadata(p, { title: 'Song', composer: 'Someone' }, ctx()))
    expect(set).toMatchObject({ title: 'Song', composer: 'Someone' })
    const cleared = expectOk(set, setMetadata(set, { composer: '' }, ctx()))
    expect('composer' in cleared).toBe(false)
    expect(cleared.title).toBe('Song')
  })
})

describe('setShowcase', () => {
  it('merges a partial update', () => {
    const p = projectWith([])
    const out = expectOk(p, setShowcase(p, { noteNames: true, background: 'ember' }, ctx()))
    expect(out.showcase).toMatchObject({ noteNames: true, background: 'ember', guideLines: true })
  })
  it('refuses invalid values', () => {
    expect(
      expectRefused(projectWith([]), (p) => setShowcase(p, { fallSeconds: 11 }, ctx())),
    ).toMatchObject({ reason: 'invalid' })
  })
})

describe('setHandColor', () => {
  it('normalizes case, refuses non-hex and clears back to no field', () => {
    const p = projectWith([])
    const set = expectOk(
      p,
      setHandColor(p, { trackId: 't1', hand: 'left', color: '#F4A259' }, ctx()),
    )
    expect(set.tracks[0]?.handColors).toEqual({ left: '#f4a259' })

    expect(
      expectRefused(set, (q) =>
        setHandColor(q, { trackId: 't1', hand: 'left', color: 'red' }, ctx()),
      ),
    ).toMatchObject({ reason: 'invalid' })

    const cleared = expectOk(
      set,
      setHandColor(set, { trackId: 't1', hand: 'left', color: null }, ctx()),
    )
    expect(cleared.tracks[0] && 'handColors' in cleared.tracks[0]).toBe(false)
  })
  it('keeps other overrides when clearing one', () => {
    const p = projectWith([])
    const track = p.tracks[0]
    if (track) track.handColors = { left: '#000000', right: '#ffffff' }
    const out = expectOk(p, setHandColor(p, { trackId: 't1', hand: 'left', color: null }, ctx()))
    expect(out.tracks[0]?.handColors).toEqual({ right: '#ffffff' })
  })
})

describe('setMetadata trimming', () => {
  it('stores text without surrounding whitespace, keeping inner spaces', () => {
    const p = projectWith([])
    const out = expectOk(
      p,
      setMetadata(p, { title: '  My Song ', composer: ' J. S. Bach ', arranger: ' Me ' }, ctx()),
    )
    expect(out).toMatchObject({ title: 'My Song', composer: 'J. S. Bach', arranger: 'Me' })
  })

  it('makes no change, and so no undo step, when only whitespace differs', () => {
    const p = projectWith([])
    const named = expectOk(p, setMetadata(p, { title: 'Song', composer: 'Bach' }, ctx()))
    const r = setMetadata(named, { title: 'Song ', composer: ' Bach' }, ctx())
    expect(r).toMatchObject({ ok: true, patches: [], inversePatches: [] })
    expect(r.ok && r.project).toBe(named)
  })
})

describe('resetHandColors', () => {
  it('drops every override in one step', () => {
    const p = projectWith([])
    const track = p.tracks[0]
    if (track) track.handColors = { left: '#000000', right: '#ffffff' }
    // expectOk also checks that undo restores both.
    const out = expectOk(p, resetHandColors(p, { trackId: 't1' }, ctx()))
    expect(out.tracks[0] && 'handColors' in out.tracks[0]).toBe(false)
  })
  it('makes no undo step when there is nothing to reset', () => {
    expect(resetHandColors(projectWith([]), { trackId: 't1' }, ctx())).toMatchObject({
      ok: true,
      patches: [],
    })
  })
  it('refuses an unknown track', () => {
    expect(
      expectRefused(projectWith([]), (p) => resetHandColors(p, { trackId: 'nope' }, ctx())),
    ).toMatchObject({ reason: 'invalid' })
  })
})
