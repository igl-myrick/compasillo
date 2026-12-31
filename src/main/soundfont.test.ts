import { mkdtemp, open, rm, truncate, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SOUNDFONT_FILE, MAX_SOUNDFONT_BYTES } from '@shared/constants'
import {
  createCrashWatch,
  createTransfers,
  openChosenSoundfont,
  openSoundfont,
  soundfontPath,
} from './soundfont'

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

const GB = 1024 ** 3

describe('openSoundfont', () => {
  let dir = ''
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sf-test-'))
  })
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })
  const sized = async (bytes: number): Promise<string> => {
    const file = join(dir, 'sized.sf2')
    await writeFile(file, HEADER)
    await truncate(file, bytes)
    return file
  }
  /** Opens it only to see whether it's accepted. */
  const verdict = async (path: string, memory = 16 * GB): Promise<string> => {
    const result = await openSoundfont(path, memory)
    if (!result.ok) return result.reason
    await result.file.close()
    return 'ok'
  }

  it('gives the size and name of a soundfont', async () => {
    const file = join(dir, 'tiny.sf3')
    await writeFile(file, Buffer.concat([HEADER, Buffer.from([1, 2, 3, 4])]))
    const result = await openSoundfont(file, 16 * GB)
    expect(result).toMatchObject({ ok: true, name: 'tiny.sf3', size: 16 })
    if (result.ok) await result.file.close()
  })

  it('tells a missing file from one that is not a file', async () => {
    expect(await verdict(join(dir, 'nope.sf3'))).toBe('missing')
    expect(await verdict(dir)).toBe('unreadable')
  })

  it('refuses what is not a soundfont, whatever its name', async () => {
    const file = join(dir, 'secrets.sf2')
    for (const content of ['', 'RIFF', 'password=hunter2', 'RIFF\0\0\0\0WAVE']) {
      await writeFile(file, content)
      expect(await verdict(file), content).toBe('unreadable')
    }
  })

  it('takes a file just under the limit and refuses one over it', async () => {
    expect(await verdict(await sized(MAX_SOUNDFONT_BYTES))).toBe('ok')
    expect(await verdict(await sized(MAX_SOUNDFONT_BYTES + 1))).toBe('too-large')
  })

  it('refuses a file that would need more than a quarter of the memory', async () => {
    const file = await sized(1_300_000_000)
    expect(await verdict(file, 8 * GB)).toBe('ok')
    expect(await verdict(file, 4 * GB)).toBe('no-memory')
  })

  it.skipIf(process.platform === 'win32')('refuses a device, which would never end', async () => {
    expect(await verdict('/dev/zero')).toBe('unreadable')
  })
})

describe('openChosenSoundfont', () => {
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
  const choose = async (own: string | null, builtInOnly = false) => {
    const result = await openChosenSoundfont(own, builtIn, builtInOnly, 16 * GB)
    if (result.ok) await result.file.close()
    return result
  }

  it("opens the user's own", async () => {
    expect(await choose(mine)).toMatchObject({ name: 'mine.sf2', builtIn: false, fellBack: null })
  })

  it('opens the built-in one when there is no other, or when asked to', async () => {
    const builtInOne = { ok: true, name: 'built-in.sf3', builtIn: true, fellBack: null }
    expect(await choose(null)).toMatchObject(builtInOne)
    expect(await choose(mine, true)).toMatchObject(builtInOne)
  })

  it('falls back when the file is gone or broken', async () => {
    expect(await choose(join(dir, 'gone.sf2'))).toMatchObject({
      builtIn: true,
      fellBack: 'missing',
    })
    expect(await choose(dir)).toMatchObject({ builtIn: true, fellBack: 'unreadable' })
  })
})

describe('createTransfers', () => {
  let dir = ''
  let path = ''
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sf-transfer-'))
    path = join(dir, 'ten.sf2')
    await writeFile(path, Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]))
  })
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })
  /** A transfer of the file, with a spy on closing it. */
  const begin = async (transfers: ReturnType<typeof createTransfers>, size = 10) => {
    const file = await open(path, 'r')
    const close = vi.spyOn(file, 'close')
    return { id: transfers.start(file, size), close }
  }

  it('hands the file out in order and closes it after the last piece', async () => {
    const transfers = createTransfers(4)
    const { id, close } = await begin(transfers)
    expect(await transfers.next(id)).toEqual(new Uint8Array([0, 1, 2, 3]))
    expect(await transfers.next(id)).toEqual(new Uint8Array([4, 5, 6, 7]))
    expect(close).not.toHaveBeenCalled()
    expect(await transfers.next(id)).toEqual(new Uint8Array([8, 9]))
    expect(close).toHaveBeenCalledTimes(1)
    expect(await transfers.next(id)).toBeNull()
  })

  it('stops at the size that was checked, and fails if the file got shorter', async () => {
    const transfers = createTransfers(8)
    const grown = await begin(transfers, 5)
    expect(await transfers.next(grown.id)).toEqual(new Uint8Array([0, 1, 2, 3, 4]))
    expect(await transfers.next(grown.id)).toBeNull()
    const shrunk = await begin(transfers, 12)
    expect(await transfers.next(shrunk.id)).toHaveLength(8)
    expect(await transfers.next(shrunk.id)).toBeNull()
    expect(shrunk.close).toHaveBeenCalledTimes(1)
  })

  it('keeps few files open, and lets go of all of them when asked', async () => {
    const transfers = createTransfers(4)
    const first = await begin(transfers)
    const rest = [await begin(transfers), await begin(transfers), await begin(transfers)]
    expect(first.close).not.toHaveBeenCalled()
    rest.push(await begin(transfers))
    expect(first.close).toHaveBeenCalledTimes(1)
    expect(await transfers.next(first.id)).toBeNull()
    await transfers.closeAll()
    for (const { close } of rest) expect(close).toHaveBeenCalledTimes(1)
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
