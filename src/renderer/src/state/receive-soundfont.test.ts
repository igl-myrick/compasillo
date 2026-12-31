import { describe, expect, it, vi } from 'vitest'
import { createSoundfontReceiver, type SoundfontApi } from './receive-soundfont'

const opened = { ok: true, transfer: 1, size: 5, name: 'a.sf2' } as const
const setup = (pieces: (Uint8Array | null)[], own = true) => {
  const left = [...pieces]
  const readSoundfont = vi.fn<SoundfontApi['readSoundfont']>((builtIn) =>
    Promise.resolve({ ...opened, builtIn: builtIn || !own, fellBack: null }),
  )
  const readSoundfontChunk = vi.fn(() => Promise.resolve(left.shift() ?? null))
  const chooseSoundfont = vi.fn<SoundfontApi['chooseSoundfont']>(() => Promise.resolve(opened))
  const receiver = createSoundfontReceiver({ readSoundfont, readSoundfontChunk, chooseSoundfont })
  return { receiver, readSoundfont, readSoundfontChunk, chooseSoundfont }
}
const A = new Uint8Array([1, 2, 3])
const B = new Uint8Array([4, 5])

describe('receiving a soundfont in pieces', () => {
  it('puts the pieces together', async () => {
    const t = setup([A, B])
    const file = await t.receiver.choose()
    expect(file).toMatchObject({ ok: true, name: 'a.sf2' })
    if (file.ok) expect([...new Uint8Array(file.bytes)]).toEqual([1, 2, 3, 4, 5])
    expect(t.readSoundfontChunk).toHaveBeenCalledTimes(2)
    expect(t.readSoundfontChunk).toHaveBeenCalledWith(1)
  })

  it('a chosen file that breaks off, or runs over, is unreadable', async () => {
    for (const pieces of [[A, null], [A, A], [new Uint8Array(0)]]) {
      expect(await setup(pieces).receiver.choose()).toEqual({ ok: false, reason: 'unreadable' })
    }
  })

  it('passes on why main refused', async () => {
    const t = setup([])
    t.chooseSoundfont.mockResolvedValue({ ok: false, reason: 'too-large' })
    expect(await t.receiver.choose()).toEqual({ ok: false, reason: 'too-large' })
    expect(t.readSoundfontChunk).not.toHaveBeenCalled()
  })

  it("falls back to the built-in one when the user's own breaks off", async () => {
    const t = setup([A, null, A, B])
    expect(await t.receiver.read(false)).toMatchObject({
      ok: true,
      builtIn: true,
      fellBack: 'unreadable',
    })
    expect(t.readSoundfont.mock.calls).toEqual([[false], [true]])
  })

  it('has nothing left when the built-in one breaks off', async () => {
    const t = setup([null], false)
    expect(await t.receiver.read(false)).toEqual({ ok: false, reason: 'unreadable' })
    expect(t.readSoundfont).toHaveBeenCalledTimes(1)
  })
})
