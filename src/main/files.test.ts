import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  confirmUnsavedSchema,
  documentInfoSchema,
  exportMidiSchema,
  saveFileSchema,
} from '@shared/ipc-schemas'
import {
  createPathRegistry,
  defaultFileName,
  readProjectFile,
  withExtension,
  writeFileAtomic,
} from './files'

let dir = ''

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'files-test-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const tmpFiles = async (): Promise<string[]> =>
  (await readdir(dir)).filter((name) => name.endsWith('.tmp'))

describe('createPathRegistry', () => {
  it('compares resolved paths', () => {
    const registry = createPathRegistry()
    registry.allow(join(dir, 'a', '..', 'b.cmps'))
    expect(registry.has(join(dir, 'b.cmps'))).toBe(true)
    expect(registry.has(join(dir, 'c.cmps'))).toBe(false)
    expect(registry.has(join(dir, 'a', 'b.cmps'))).toBe(false)
  })
})

describe('readProjectFile', () => {
  it('reads the text', async () => {
    const path = join(dir, 'x.cmps')
    await writeFile(path, 'hello', 'utf8')
    expect(await readProjectFile(path)).toEqual({ ok: true, file: { path, text: 'hello' } })
  })

  it('a missing file is an I/O error with the system message', async () => {
    const result = await readProjectFile(join(dir, 'missing.cmps'))
    expect(result.ok).toBe(false)
    if (result.ok || result.reason !== 'io') throw new Error('expected an io failure')
    expect(result.message.length).toBeGreaterThan(0)
  })
})

describe('writeFileAtomic', () => {
  it('writes the exact text and leaves no temporary file', async () => {
    const path = join(dir, 'song.cmps')
    await writeFileAtomic(path, 'one\n')
    await writeFileAtomic(path, 'two ♯\n')
    expect(await readFile(path, 'utf8')).toBe('two ♯\n')
    expect(await tmpFiles()).toEqual([])
  })

  // Review Focus 1: a save that fails halfway leaves what was there untouched.
  it('a failed rename leaves the target unchanged and no temporary file', async () => {
    const target = join(dir, 'taken.cmps')
    await mkdir(target)
    await writeFile(join(target, 'inside.txt'), 'old', 'utf8')
    await expect(writeFileAtomic(target, 'new')).rejects.toThrow()
    expect(await readFile(join(target, 'inside.txt'), 'utf8')).toBe('old')
    expect(await tmpFiles()).toEqual([])
  })

  it('refuses a read-only file and names it, not a temporary file', async () => {
    const path = join(dir, 'locked.cmps')
    await writeFile(path, 'old', 'utf8')
    await chmod(path, 0o444)
    try {
      const error: unknown = await writeFileAtomic(path, 'new').catch((e: unknown) => e)
      if (!(error instanceof Error)) throw new Error('it was replaced')
      expect(error.message).toContain('locked.cmps')
      expect(error.message).not.toContain('.tmp')
      expect(await readFile(path, 'utf8')).toBe('old')
    } finally {
      await chmod(path, 0o644)
    }
  })

  it('a failure names the file being saved, not the temporary one', async () => {
    const path = join(dir, 'nope', 'a.cmps')
    const error: unknown = await writeFileAtomic(path, 'x').catch((e: unknown) => e)
    if (!(error instanceof Error)) throw new Error('it was written')
    expect(error.message).toContain(path)
    expect(error.message).not.toContain('.tmp')
  })

  // Windows has no such permissions, and links there need special rights.
  describe.skipIf(process.platform === 'win32')('on macOS and Linux', () => {
    it.each([0o600, 0o664])('keeps the permissions %o', async (mode) => {
      const path = join(dir, 'song.cmps')
      await writeFile(path, 'old', 'utf8')
      await chmod(path, mode)
      await writeFileAtomic(path, 'new')
      expect((await stat(path)).mode & 0o777).toBe(mode)
    })

    it('writes through a link and leaves the link in place', async () => {
      const real = join(dir, 'real')
      await mkdir(real)
      await writeFile(join(real, 'song.cmps'), 'old', 'utf8')
      const link = join(dir, 'link.cmps')
      await symlink(join(real, 'song.cmps'), link)
      await writeFileAtomic(link, 'new')
      expect((await lstat(link)).isSymbolicLink()).toBe(true)
      expect(await readFile(join(real, 'song.cmps'), 'utf8')).toBe('new')
    })
  })

  it('a failed write to a missing folder rejects', async () => {
    await expect(writeFileAtomic(join(dir, 'nope', 'a.cmps'), 'x')).rejects.toThrow()
  })
})

describe('defaultFileName', () => {
  it('removes characters no OS allows', () => {
    expect(defaultFileName('A/B: "C"?')).toBe('AB C.cmps')
  })
  it('falls back to Untitled', () => {
    expect(defaultFileName('  ...  ')).toBe('Untitled.cmps')
  })
  it('drops control characters and trims dots and spaces', () => {
    expect(defaultFileName(' My\tsong. ')).toBe('Mysong.cmps')
  })
  it('takes another extension', () => {
    expect(defaultFileName('Für Elise', 'mid')).toBe('Für Elise.mid')
    expect(defaultFileName('月光', 'mid')).toBe('月光.mid')
  })
})

describe('withExtension', () => {
  it('adds a missing extension', () => {
    expect(withExtension('/music/Song', ['cmps'])).toBe('/music/Song.cmps')
  })
  it('keeps one that is there, whatever its case', () => {
    expect(withExtension('/music/Song.cmps', ['cmps'])).toBe('/music/Song.cmps')
    expect(withExtension('/music/Song.CMPS', ['cmps'])).toBe('/music/Song.CMPS')
    expect(withExtension('/music/Song.midi', ['mid', 'midi'])).toBe('/music/Song.midi')
  })
  it('a dot inside a title is not an extension', () => {
    expect(withExtension('/music/Nocturne Op. 9 No. 2', ['mid', 'midi'])).toBe(
      '/music/Nocturne Op. 9 No. 2.mid',
    )
  })
  it('a name that only ends in the letters still gets it', () => {
    expect(withExtension('/music/pyramid', ['mid'])).toBe('/music/pyramid.mid')
  })
})

describe('file IPC schemas', () => {
  it('saveFileSchema rejects a non-string text', () => {
    expect(saveFileSchema.safeParse({ text: 3, saveAs: false }).success).toBe(false)
    expect(saveFileSchema.safeParse({ text: '{}', saveAs: true }).success).toBe(true)
  })
  it('shortens a long title to 500 characters for display, rather than rejecting it', () => {
    const long = 'a'.repeat(5000)
    const parsed = documentInfoSchema.parse({ path: null, title: long, dirty: false })
    expect(parsed?.title).toBe(`${'a'.repeat(500)}…`)
    expect(confirmUnsavedSchema.parse({ title: long }).title).toBe(`${'a'.repeat(500)}…`)
    expect(confirmUnsavedSchema.parse({ title: 'a'.repeat(500) }).title).toBe('a'.repeat(500))
  })
  it('exportMidiSchema takes only MIDI bytes', () => {
    const midi = new TextEncoder().encode('MThd…')
    expect(exportMidiSchema.safeParse({ bytes: midi }).success).toBe(true)
    expect(exportMidiSchema.safeParse({ bytes: midi.slice(1) }).success).toBe(false)
    expect(exportMidiSchema.safeParse({ bytes: new Uint8Array() }).success).toBe(false)
    expect(exportMidiSchema.safeParse({ bytes: 'MThd' }).success).toBe(false)
  })
  it('documentInfoSchema accepts null', () => {
    expect(documentInfoSchema.safeParse(null).success).toBe(true)
    expect(documentInfoSchema.safeParse({ path: null, title: 'Song', dirty: true }).success).toBe(
      true,
    )
  })
})
