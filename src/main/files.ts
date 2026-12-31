// Reading and writing project files. Main only moves text; the renderer parses it.
import { randomBytes } from 'crypto'
import { constants } from 'fs'
import { access, lstat, open, readFile, realpath, rename, rm, stat } from 'fs/promises'
import { basename, dirname, extname, join, resolve } from 'path'
import { PROJECT_EXTENSION, DEFAULT_TITLE } from '@shared/constants'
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

const hasCode = (e: unknown, codes: readonly string[]): boolean =>
  e instanceof Error && 'code' in e && typeof e.code === 'string' && codes.includes(e.code)

/** The file a path stands for, through a link, and its permissions; null for a new file. */
const existingFile = async (path: string): Promise<{ target: string; mode: number } | null> => {
  try {
    const target = (await lstat(path)).isSymbolicLink() ? await realpath(path) : path
    return { target, mode: (await stat(target)).mode & 0o777 }
  } catch (e) {
    if (hasCode(e, ['ENOENT'])) return null
    throw e
  }
}

// Some network and removable drives have no permissions or can't flush one file. The
// save itself is still good there.
const NOT_SUPPORTED = ['ENOTSUP', 'EOPNOTSUPP', 'EINVAL', 'ENOSYS', 'EPERM']

const ifSupported = async (step: Promise<void>): Promise<void> => {
  try {
    await step
  } catch (e) {
    if (!hasCode(e, NOT_SUPPORTED)) throw e
  }
}

/** The user knows the file they saved, not the temporary one beside it. */
const withoutTempName = (e: unknown, temp: string, target: string): unknown => {
  if (e instanceof Error) {
    e.message = e.message.replaceAll(`'${temp}' -> `, '').replaceAll(temp, target)
  }
  return e
}

/**
 * Writes beside the target, then renames over it, so a failure at any point (disk
 * full, no permission) leaves the old file as it was. The rename makes a new file, so
 * what writing in place would respect is handled here: links, permissions, read-only.
 */
export const writeFileAtomic = async (
  path: string,
  content: string | Uint8Array,
): Promise<void> => {
  const existing = await existingFile(path)
  if (existing) await access(existing.target, constants.W_OK)
  const target = existing?.target ?? path
  const temp = join(dirname(target), `.${basename(target)}.${randomBytes(6).toString('hex')}.tmp`)
  try {
    const file = await open(temp, 'wx', existing?.mode)
    try {
      // The mode given to open is narrowed by the umask; this one isn't.
      if (existing) await ifSupported(file.chmod(existing.mode))
      await file.writeFile(content, 'utf8')
      // On disk before the rename, so a power cut can't leave an empty file in its place.
      await ifSupported(file.sync())
    } finally {
      await file.close()
    }
    await rename(temp, target)
  } catch (e) {
    await rm(temp, { force: true })
    throw withoutTempName(e, temp, target)
  }
}

/** The path with the first of these extensions added, unless it already has one of them. */
export const withExtension = (path: string, extensions: readonly [string, ...string[]]): string =>
  extensions.includes(extname(path).slice(1).toLowerCase()) ? path : `${path}.${extensions[0]}`

// Characters Windows forbids in file names; macOS and Linux forbid a subset.
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/g

/** A file name for the Save and Export dialogs, from the arrangement's title. */
export const defaultFileName = (title: string, extension: string = PROJECT_EXTENSION): string => {
  const name = title.replace(FORBIDDEN, '').replace(/^[\s.]+|[\s.]+$/g, '')
  return `${name || DEFAULT_TITLE}.${extension}`
}
