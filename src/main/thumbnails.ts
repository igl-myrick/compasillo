// The start screen's pictures of recent files, one PNG each in the user-data folder.
// They are only a cache: losing one shows the placeholder until the file is opened again.
import { createHash } from 'crypto'
import { mkdir, readdir, readFile, rm } from 'fs/promises'
import { join, resolve } from 'path'
import { writeFileAtomic } from './files'

export interface ThumbnailStore {
  save(path: string, png: Uint8Array): Promise<void>
  /** Null when there is none. */
  read(path: string): Promise<Uint8Array | null>
  /** Deletes the thumbnails of every other file. */
  keepOnly(paths: readonly string[]): Promise<void>
}

/** A hash, so any path makes a short, legal name that can't point outside the folder. */
const fileName = (path: string): string =>
  `${createHash('sha256').update(resolve(path)).digest('hex')}.png`

export const createThumbnailStore = (folder: string): ThumbnailStore => {
  // One at a time: a read right after a save finds it, and keepOnly never deletes a
  // file that is still being written.
  let last: Promise<unknown> = Promise.resolve()
  const queued = <T>(action: () => Promise<T>): Promise<T> => {
    const run = last.then(action)
    last = run.catch(() => undefined)
    return run
  }

  return {
    save: (path, png) =>
      queued(async () => {
        await mkdir(folder, { recursive: true })
        await writeFileAtomic(join(folder, fileName(path)), png)
      }),
    read: (path) =>
      queued(async () => {
        try {
          return await readFile(join(folder, fileName(path)))
        } catch {
          return null
        }
      }),
    keepOnly: (paths) =>
      queued(async () => {
        const kept = new Set(paths.map(fileName))
        const names = await readdir(folder).catch(() => [])
        for (const name of names) {
          if (!kept.has(name)) await rm(join(folder, name), { force: true })
        }
      }),
  }
}
