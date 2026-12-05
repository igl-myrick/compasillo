import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DEFAULT_SOUNDFONT_FILE } from '@shared/constants'
import { readSoundfont, soundfontPath } from './soundfont'

describe('soundfontPath', () => {
  it('packaged: next to the app under resources', () => {
    expect(soundfontPath(true, join('res'), join('app'))).toBe(
      join('res', 'soundfonts', DEFAULT_SOUNDFONT_FILE),
    )
  })

  it('development: in the repository resources folder', () => {
    expect(soundfontPath(false, join('res'), join('app'))).toBe(
      join('app', 'resources', 'soundfonts', DEFAULT_SOUNDFONT_FILE),
    )
  })

  it('the override applies only when not packaged', () => {
    expect(soundfontPath(false, 'res', 'app', join('over'))).toBe(
      join('over', DEFAULT_SOUNDFONT_FILE),
    )
    expect(soundfontPath(true, join('res'), join('app'), join('over'))).toBe(
      join('res', 'soundfonts', DEFAULT_SOUNDFONT_FILE),
    )
  })
})

describe('readSoundfont', () => {
  let dir = ''
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sf-test-'))
  })
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('a missing file is reported as missing', async () => {
    expect(await readSoundfont(join(dir, 'nope.sf3'))).toEqual({ ok: false, reason: 'missing' })
  })

  it('a directory is unreadable', async () => {
    expect(await readSoundfont(dir)).toEqual({ ok: false, reason: 'unreadable' })
  })

  it('returns exactly the file bytes with its name', async () => {
    const file = join(dir, 'tiny.sf3')
    await writeFile(file, Buffer.from([1, 2, 3, 4]))
    const result = await readSoundfont(file)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.name).toBe('tiny.sf3')
    expect(result.bytes.byteLength).toBe(4)
    expect([...new Uint8Array(result.bytes)]).toEqual([1, 2, 3, 4])
  })
})
