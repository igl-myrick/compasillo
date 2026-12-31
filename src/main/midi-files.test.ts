import { mkdtemp, open, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MAX_MIDI_BYTES } from '@shared/constants'
import { readMidiFile } from './midi-files'

let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'midi-files-test-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('readMidiFile', () => {
  it('gives the bytes, and the name without its extension', async () => {
    const path = join(dir, 'Song.name.mid')
    await writeFile(path, new Uint8Array([1, 2, 3]))
    const result = await readMidiFile(path)
    expect(result).toMatchObject({ ok: true, name: 'Song.name' })
    expect(result.ok && [...result.bytes]).toEqual([1, 2, 3])
  })

  it('reports a missing file', async () => {
    expect(await readMidiFile(join(dir, 'gone.mid'))).toMatchObject({ ok: false, reason: 'io' })
  })

  it('refuses a file too large to be MIDI without reading it', async () => {
    const path = join(dir, 'huge.mid')
    const file = await open(path, 'w')
    await file.truncate(MAX_MIDI_BYTES + 1)
    await file.close()
    expect(await readMidiFile(path)).toEqual({
      ok: false,
      reason: 'io',
      message: 'The file is larger than 64 MB.',
    })
  })
})
