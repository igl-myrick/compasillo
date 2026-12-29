import { mkdir, mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join, sep } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/settings-schema'
import { createSettingsStore } from './settings'

let dir = ''
let file = ''
let clock = 0
const home = join(tmpdir(), 'home-of-test')
const existing = new Set<string>()
/** Links, and the file each leads to. */
const links = new Map<string, string>()
const deps = {
  now: () => new Date(Date.UTC(2026, 0, 1) + clock++ * 1000),
  exists: (path: string) => existing.has(path),
  realPath: (path: string) => links.get(path) ?? path,
  home,
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'settings-test-'))
  file = join(dir, 'settings.json')
  clock = 0
  existing.clear()
  links.clear()
})

afterEach(async () => {
  vi.useRealTimers()
  await rm(dir, { recursive: true, force: true })
})

const onDisk = async (): Promise<unknown> => JSON.parse(await readFile(file, 'utf8')) as unknown

describe('createSettingsStore', () => {
  it('a missing file gives the defaults', async () => {
    const store = await createSettingsStore(file, deps)
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
  })

  it('invalid JSON gives the defaults, and the next update writes valid JSON', async () => {
    await writeFile(file, '{not json', 'utf8')
    const store = await createSettingsStore(file, deps)
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
    await store.update({ snap: false })
    expect(await onDisk()).toMatchObject({ snap: false, grid: 'eighth' })
  })

  it('reads a file saved with a byte-order mark', async () => {
    await writeFile(file, `\uFEFF${JSON.stringify({ grid: 'half' })}`, 'utf8')
    expect((await createSettingsStore(file, deps)).get().grid).toBe('half')
  })

  // A folder in its place stands in for a file another program has locked.
  it('never overwrites a file it could not read, and catches up once it can', async () => {
    await mkdir(file)
    const store = await createSettingsStore(file, deps)
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
    await expect(store.update({ snap: false })).rejects.toThrow()
    // The choice still holds for this session.
    expect(store.get().snap).toBe(false)

    await rm(file, { recursive: true })
    const kept = [{ path: '/old.cmps', title: 'Old', openedAt: '2026-01-01T00:00:00.000Z' }]
    await writeFile(file, JSON.stringify({ grid: 'half', handSideBars: true, recent: kept }))
    await store.addRecent('/new.cmps', 'New')
    expect(await onDisk()).toMatchObject({
      grid: 'half',
      handSideBars: true,
      snap: false,
      recent: [{ path: '/new.cmps' }, { path: '/old.cmps' }],
    })
    expect(store.get().grid).toBe('half')
  })

  it('waits out a short lock at startup', async () => {
    // Holding the retry timer keeps a read from landing while the file is being
    // swapped, when it would rightly find no settings at all.
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    await mkdir(file)
    const opening = createSettingsStore(file, deps)
    while (vi.getTimerCount() === 0) await new Promise((done) => setImmediate(done))
    await rm(file, { recursive: true })
    await writeFile(file, JSON.stringify({ grid: 'half' }))
    vi.runAllTimers()
    expect((await opening).get().grid).toBe('half')
  })

  it('an update is written to the file', async () => {
    const store = await createSettingsStore(file, deps)
    await store.update({ grid: 'quarter' })
    expect(await onDisk()).toMatchObject({ grid: 'quarter' })
    const reopened = await createSettingsStore(file, deps)
    expect(reopened.get().grid).toBe('quarter')
  })

  it('quick updates are written in order and none is lost', async () => {
    const store = await createSettingsStore(file, deps)
    await Promise.all([
      store.update({ grid: 'half' }),
      store.update({ snap: false }),
      store.update({ handSideBars: true }),
    ])
    expect(await onDisk()).toMatchObject({ grid: 'half', snap: false, handSideBars: true })
  })

  it('adding the same path again moves it to the top with the new title and time', async () => {
    const store = await createSettingsStore(file, deps)
    await store.addRecent('/a.cmps', 'A')
    await store.addRecent('/b.cmps', 'B')
    await store.addRecent('/a.cmps', 'A again')
    const recent = store.get().recent
    expect(recent.map((r) => r.path)).toEqual(['/a.cmps', '/b.cmps'])
    expect(recent[0]?.title).toBe('A again')
    expect(recent[0]?.openedAt).toBe(new Date(Date.UTC(2026, 0, 1) + 2000).toISOString())
  })

  it('a file opened through a link replaces its own entry, and the other way around', async () => {
    links.set('/link.cmps', '/a.cmps')
    const store = await createSettingsStore(file, deps)
    await store.addRecent('/a.cmps', 'A')
    await store.addRecent('/b.cmps', 'B')
    await store.addRecent('/link.cmps', 'A')
    expect(store.get().recent.map((r) => r.path)).toEqual(['/link.cmps', '/b.cmps'])
    await store.addRecent('/a.cmps', 'A')
    expect(store.get().recent.map((r) => r.path)).toEqual(['/a.cmps', '/b.cmps'])
  })

  it('keeps a missing soundfont in the file, and shows its name', async () => {
    const store = await createSettingsStore(file, deps)
    expect(store.view().soundfont).toBeNull()
    await store.setSoundfont('/sf/Grand.sf2')
    expect(store.view().soundfont).toEqual({ name: 'Grand.sf2', missing: true })
    expect(await onDisk()).toMatchObject({ soundfontPath: '/sf/Grand.sf2' })
    existing.add('/sf/Grand.sf2')
    expect(store.view().soundfont).toEqual({ name: 'Grand.sf2', missing: false })
    expect(store.view()).not.toHaveProperty('soundfontPath')
    await store.setSoundfont(null)
    expect(store.view().soundfont).toBeNull()
  })

  it('keeps the ten newest paths', async () => {
    const store = await createSettingsStore(file, deps)
    for (let i = 0; i < 11; i++) await store.addRecent(`/song-${i}.cmps`, `Song ${i}`)
    const paths = store.get().recent.map((r) => r.path)
    expect(paths).toHaveLength(10)
    expect(paths[0]).toBe('/song-10.cmps')
    expect(paths).not.toContain('/song-0.cmps')
  })

  it('a very long title is shortened so the entry survives the next read', async () => {
    const store = await createSettingsStore(file, deps)
    await store.addRecent('/long.cmps', 'a'.repeat(5000))
    const reopened = await createSettingsStore(file, deps)
    expect(reopened.get().recent[0]?.title).toBe(`${'a'.repeat(499)}…`)
  })

  it('removeRecent drops the path', async () => {
    const store = await createSettingsStore(file, deps)
    await store.addRecent('/a.cmps', 'A')
    await store.addRecent('/b.cmps', 'B')
    await store.removeRecent('/a.cmps')
    expect(store.get().recent.map((r) => r.path)).toEqual(['/b.cmps'])
    expect(await onDisk()).toMatchObject({ recent: [{ path: '/b.cmps' }] })
  })

  it('view marks missing files and shows the home folder as ~', async () => {
    const inHome = join(home, 'Music', 'a.cmps')
    existing.add(inHome)
    const store = await createSettingsStore(file, deps)
    await store.addRecent('/gone.cmps', 'Gone')
    await store.addRecent(inHome, 'A')
    const [first, second] = store.view().recent
    expect(first).toMatchObject({ path: inHome, exists: true })
    expect(first?.displayPath).toBe(['~', 'Music', 'a.cmps'].join(sep))
    expect(second).toMatchObject({ path: '/gone.cmps', exists: false, displayPath: '/gone.cmps' })
  })

  it('a folder that only starts with the home path is not shown as ~', async () => {
    const store = await createSettingsStore(file, deps)
    const lookalike = `${home}-other${sep}a.cmps`
    await store.addRecent(lookalike, 'A')
    expect(store.view().recent[0]?.displayPath).toBe(lookalike)
  })
})
