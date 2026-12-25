// An edit that leaves every value as it was changes nothing: no patches, so no undo
// step, no lost redo and no unsaved mark (D13). Every command that sets a value is here.
import { describe, expect, it } from 'vitest'
import type { Project } from '../types'
import { assignHand } from './hands'
import { changeKeyChange, changeMeterChange, changeTempoChange } from './markers'
import { changeVelocityBy, moveNotes, resizeNotes, setVelocity } from './notes'
import { setHandColor, setLayout, setMetadata, setShowcase } from './project'
import { ctx, expectOk, note, projectWith } from './test-helpers'
import type { CommandResult } from './types'

const project = (): Project => {
  const p = projectWith([note('a', 60, 0, 480, 'left'), note('b', 64, 480, 480, 'left')])
  p.meterChanges = [{ tick: 0, numerator: 7, denominator: 8, groups: [2, 2, 3] }]
  const track = p.tracks[0]
  if (track) track.handColors = { left: '#112233' }
  return p
}
const noteIds = ['a', 'b']

const UNCHANGED: Record<string, (p: Project) => CommandResult> = {
  tempo: (p) => changeTempoChange(p, { tick: 0, bpm: 120 }, ctx()),
  meter: (p) =>
    changeMeterChange(
      p,
      { tick: 0, meter: { numerator: 7, denominator: 8, groups: [2, 2, 3] } },
      ctx(),
    ),
  key: (p) => changeKeyChange(p, { tick: 0, key: { tonic: 'C', mode: 'major' } }, ctx()),
  layout: (p) => setLayout(p, { layout: 88 }, ctx()),
  metadata: (p) => setMetadata(p, { title: p.title, composer: '' }, ctx()),
  showcase: (p) => setShowcase(p, { noteNames: false }, ctx()),
  'hand color': (p) => setHandColor(p, { trackId: 't1', hand: 'left', color: '#112233' }, ctx()),
  hand: (p) => assignHand(p, { noteIds, hand: 'left' }, ctx()),
  velocity: (p) => setVelocity(p, { noteIds, velocity: 80 }, ctx()),
  'velocity step': (p) => changeVelocityBy(p, { noteIds, delta: 0 }, ctx()),
  move: (p) => moveNotes(p, { noteIds, deltaTick: 0, deltaPitch: 0 }, ctx()),
  resize: (p) => resizeNotes(p, { noteIds, edge: 'end', deltaTick: 0 }, ctx()),
}

describe('an edit that changes nothing', () => {
  it.each(Object.entries(UNCHANGED))('%s: makes no patches', (_name, run) => {
    const before = project()
    const result = run(before)
    expect(result).toMatchObject({ ok: true, patches: [], inversePatches: [] })
    expect(expectOk(before, result)).toBe(before)
  })

  it('still changes beat groups, the only difference between two meters', () => {
    const before = project()
    const meter = { numerator: 7, denominator: 8, groups: [3, 2, 2] } as const
    const after = expectOk(
      before,
      changeMeterChange(before, { tick: 0, meter: { ...meter, groups: [3, 2, 2] } }, ctx()),
    )
    expect(after.meterChanges[0]?.groups).toEqual([3, 2, 2])
  })
})
