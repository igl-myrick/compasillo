import { mkdtemp, readdir, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { thumbnailSaveSchema } from '@shared/ipc-schemas'
import { createThumbnailStore } from './thumbnails'

let dir = ''
let folder = ''

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'thumbnails-test-'))
  folder = join(dir, 'thumbnails')
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const a = join('/music', 'a.cmps')
const b = join('/music', 'b.cmps')
const bytes = (...values: number[]): Uint8Array => new Uint8Array(values)

describe('createThumbnailStore', () => {
  it('reads back what was saved, the newest when saved twice', async () => {
    const store = createThumbnailStore(folder)
    await store.save(a, bytes(1, 2, 3))
    expect([...((await store.read(a)) ?? [])]).toEqual([1, 2, 3])
    await store.save(a, bytes(4))
    expect([...((await store.read(a)) ?? [])]).toEqual([4])
  })

  it('has nothing for a file it never saw', async () => {
    expect(await createThumbnailStore(folder).read(a)).toBeNull()
  })

  it('a read asked for right after a save waits for it', async () => {
    const store = createThumbnailStore(folder)
    const saving = store.save(a, bytes(7))
    expect([...((await store.read(a)) ?? [])]).toEqual([7])
    await saving
  })

  it('keeps only the named files’ thumbnails', async () => {
    const store = createThumbnailStore(folder)
    await store.save(a, bytes(1))
    await store.save(b, bytes(2))
    await store.keepOnly([b])
    expect(await store.read(a)).toBeNull()
    expect([...((await store.read(b)) ?? [])]).toEqual([2])
    expect(await readdir(folder)).toHaveLength(1)
  })

  it('keeping only some is fine before anything was saved', async () => {
    await expect(createThumbnailStore(folder).keepOnly([a])).resolves.toBeUndefined()
  })

  it('stays inside its folder whatever the path', async () => {
    const store = createThumbnailStore(folder)
    const odd = ['../../escape.cmps', '/音楽/ピアノ.cmps', `/${'x'.repeat(400)}.cmps`]
    for (const path of odd) await store.save(path, bytes(1))
    expect(await readdir(dir)).toEqual(['thumbnails'])
    const names = await readdir(folder)
    expect(names).toHaveLength(odd.length)
    for (const name of names) expect(name).toMatch(/^[0-9a-f]{64}\.png$/)
  })
})

describe('thumbnailSaveSchema', () => {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  const accepts = (png: unknown): boolean => thumbnailSaveSchema.safeParse({ path: a, png }).success

  it('takes a PNG of up to 256 KB and nothing else', () => {
    expect(accepts(bytes(...signature, 1))).toBe(true)
    const big = new Uint8Array(256 * 1024 + 1)
    big.set(signature)
    expect(accepts(big.slice(0, -1))).toBe(true)
    expect(accepts(big)).toBe(false)
    expect(accepts(bytes(1, 2, 3))).toBe(false)
    expect(accepts(bytes())).toBe(false)
    expect(accepts('png')).toBe(false)
  })
})
