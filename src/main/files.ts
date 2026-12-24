// Reading and writing project files. Main only moves text; the renderer parses it.
import { randomBytes } from 'crypto'
import { readFile, rename, rm, writeFile } from 'fs/promises'
import { basename, dirname, join, resolve } from 'path'
import { PROJECT_EXTENSION } from '@shared/constants'
import type { OpenResult } from '@shared/ipc'

/**
 * The paths main has handed the renderer (from a dialog, the recent list or a launch
 * argument). The renderer may only ask for these, so it can never read an arbitrary file.
 */
export const createPathRegistry = (): {
  allow(path: string): void
  has(path: string): boolean
} => {
  const allowed = new Set<string>()
  return {
    allow: (path) => {
      allowed.add(resolve(path))
    },
    has: (path) => allowed.has(resolve(path)),
  }
}

const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e))

export const readProjectFile = async (path: string): Promise<OpenResult> => {
  try {
    return { ok: true, file: { path, text: await readFile(path, 'utf8') } }
  } catch (e) {
    return { ok: false, reason: 'io', message: errorMessage(e) }
  }
}

/**
 * Writes beside the target, then renames over it, so a failure at any point (disk
 * full, no permission) leaves the old file as it was.
 */
export const writeFileAtomic = async (path: string, text: string): Promise<void> => {
  const temp = join(dirname(path), `.${basename(path)}.${randomBytes(6).toString('hex')}.tmp`)
  try {
    await writeFile(temp, text, 'utf8')
    await rename(temp, path)
  } catch (e) {
    await rm(temp, { force: true })
    throw e
  }
}

// Characters Windows forbids in file names; macOS and Linux forbid a subset.
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/g

/** A file name for the Save dialog, from the arrangement's title. */
export const defaultFileName = (title: string): string => {
  const name = title.replace(FORBIDDEN, '').replace(/^[\s.]+|[\s.]+$/g, '')
  return `${name || 'Untitled'}.${PROJECT_EXTENSION}`
}
