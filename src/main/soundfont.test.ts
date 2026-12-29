import { mkdtemp, rm, truncate, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DEFAULT_SOUNDFONT_FILE, MAX_SOUNDFONT_BYTES } from '@shared/constants'
import { createCrashWatch, readChosenSoundfont, readSoundfont, soundfontPath } from './soundfont'

/** The least that says it's a soundfont. */
const HEADER = Buffer.from('RIFF\u0004\u0000\u0000\u0000sfbk', 'latin1')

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
    await writeFile(file, Buffer.concat([HEADER, Buffer.from([1, 2, 3, 4])]))
    const result = await readSoundfont(file)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.name).toBe('tiny.sf3')
    expect(result.bytes.byteLength).toBe(16)
    expect([...new Uint8Array(result.bytes)].slice(12)).toEqual([1, 2, 3, 4])
  })

  it('refuses what is not a soundfont, whatever its name', async () => {
    const file = join(dir, 'secrets.sf2')
    for (const content of ['', 'RIFF', 'password=hunter2', 'RIFF\0\0\0\0WAVE']) {
      await writeFile(file, content)
      expect(await readSoundfont(file), content).toEqual({ ok: false, reason: 'unreadable' })
    }
  })

  it('refuses a file over the limit without reading it', async () => {
    const file = join(dir, 'huge.sf2')
    await writeFile(file, HEADER)
    await truncate(file, MAX_SOUNDFONT_BYTES + 1)
    expect(await readSoundfont(file)).toEqual({ ok: false, reason: 'unreadable' })
  })

  it.skipIf(process.platform === 'win32')('refuses a device, which would never end', async () => {
    expect(await readSoundfont('/dev/zero')).toEqual({ ok: false, reason: 'unreadable' })
  })
})

describe('readChosenSoundfont', () => {
  let dir = ''
  let builtIn = ''
  let mine = ''
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sf-chosen-'))
    builtIn = join(dir, 'built-in.sf3')
    mine = join(dir, 'mine.sf2')
    await writeFile(builtIn, HEADER)
    await writeFile(mine, HEADER)
  })
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })
  it("reads the user's own", async () => {
    expect(await readChosenSoundfont(mine, builtIn, false)).toMatchObject({
      ok: true,
      name: 'mine.sf2',
      builtIn: false,
      fellBack: null,
    })
  })

  it('reads the built-in one when there is no other, or when asked to', async () => {
    const builtInOne = { ok: true, name: 'built-in.sf3', builtIn: true, fellBack: null }
    expect(await readChosenSoundfont(null, builtIn, false)).toMatchObject(builtInOne)
    expect(await readChosenSoundfont(mine, builtIn, true)).toMatchObject(builtInOne)
  })

  it('falls back when the file is gone or broken', async () => {
    const fallback = (path: string) => readChosenSoundfont(path, builtIn, false)
    expect(await fallback(join(dir, 'gone.sf2'))).toMatchObject({
      builtIn: true,
      fellBack: 'missing',
    })
    expect(await fallback(dir)).toMatchObject({ builtIn: true, fellBack: 'unreadable' })
  })
})

describe('createCrashWatch', () => {
  it('blames the soundfont only for a crash soon after the page was given it', () => {
    let now = 0
    const watch = createCrashWatch(() => now)
    expect(watch.blames('/a.sf2')).toBe(false)
    watch.given('/a.sf2')
    now = 59_000
    expect(watch.blames('/a.sf2')).toBe(true)
    // Another one was being tried; the saved one is innocent.
    expect(watch.blames('/b.sf2')).toBe(false)
    expect(watch.blames(null)).toBe(false)
    now = 61_000
    expect(watch.blames('/a.sf2')).toBe(false)
  })
})
