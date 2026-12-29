import { open, stat, type FileHandle } from 'fs/promises'
import { basename, join } from 'path'
import { DEFAULT_SOUNDFONT_FILE, MAX_SOUNDFONT_BYTES } from '@shared/constants'
import type { IpcChannels } from '@shared/ipc'

export type ReadSoundfontResult =
  { ok: true; bytes: ArrayBuffer; name: string } | { ok: false; reason: 'missing' | 'unreadable' }

/**
 * Where the bundled soundfont lives. The override (a test switch) is honored only
 * when not packaged, so a shipped app can't be pointed at another file.
 */
export function soundfontPath(
  isPackaged: boolean,
  resourcesPath: string,
  appPath: string,
  devOverrideDir?: string,
): string {
  if (isPackaged) return join(resourcesPath, 'soundfonts', DEFAULT_SOUNDFONT_FILE)
  if (devOverrideDir !== undefined) return join(devOverrideDir, DEFAULT_SOUNDFONT_FILE)
  return join(appPath, 'resources', 'soundfonts', DEFAULT_SOUNDFONT_FILE)
}

const HEADER_BYTES = 12

/** Fills the buffer from the start of the file; false if the file ends first. */
const readFully = async (file: FileHandle, into: Uint8Array): Promise<boolean> => {
  for (let at = 0; at < into.length;) {
    const { bytesRead } = await file.read(into, at, into.length - at, at)
    if (bytesRead === 0) return false
    at += bytesRead
  }
  return true
}

/**
 * Reads a file only if it's a regular one, not too large, and starts like a soundfont.
 * Whether the rest is sound is checked in the sandboxed page, which is where it's parsed.
 */
export async function readSoundfont(path: string): Promise<ReadSoundfontResult> {
  try {
    // Before opening it: opening a pipe would wait for someone to write to it.
    if (!(await stat(path)).isFile()) return { ok: false, reason: 'unreadable' }
    const file = await open(path, 'r')
    try {
      const { size } = await file.stat()
      if (size > MAX_SOUNDFONT_BYTES) return { ok: false, reason: 'unreadable' }
      const header = Buffer.alloc(HEADER_BYTES)
      if (!(await readFully(file, header))) return { ok: false, reason: 'unreadable' }
      if (header.toString('latin1', 0, 4) !== 'RIFF' || header.toString('latin1', 8) !== 'sfbk') {
        return { ok: false, reason: 'unreadable' }
      }
      // Exactly the size that was checked, even if the file is growing.
      const bytes = new ArrayBuffer(size)
      if (!(await readFully(file, new Uint8Array(bytes)))) {
        return { ok: false, reason: 'unreadable' }
      }
      return { ok: true, bytes, name: basename(path) }
    } finally {
      await file.close()
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    return { ok: false, reason: code === 'ENOENT' ? 'missing' : 'unreadable' }
  }
}

/** The user's own soundfont if there is one and it can be read, else the built-in one. */
export async function readChosenSoundfont(
  own: string | null,
  builtInPath: string,
  builtInOnly: boolean,
): Promise<IpcChannels['audio:read-soundfont']['response']> {
  let fellBack: 'missing' | 'unreadable' | null = null
  if (own !== null && !builtInOnly) {
    const file = await readSoundfont(own)
    if (file.ok) return { ...file, builtIn: false, fellBack }
    fellBack = file.reason
  }
  const file = await readSoundfont(builtInPath)
  return file.ok ? { ...file, builtIn: true, fellBack } : file
}

/** Loading takes seconds; a crash long after it has some other cause. */
const BLAME_MS = 60_000

/** Whether a crash of the page is likely the fault of the soundfont it was just given. */
export const createCrashWatch = (
  now: () => number,
): { given(path: string): void; blames(savedPath: string | null): boolean } => {
  let last: { path: string; at: number } | null = null
  return {
    given: (path) => {
      last = { path, at: now() }
    },
    blames: (savedPath) => last !== null && last.path === savedPath && now() - last.at <= BLAME_MS,
  }
}
