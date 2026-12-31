import { open, stat, type FileHandle } from 'fs/promises'
import { basename, join } from 'path'
import { DEFAULT_SOUNDFONT_FILE, MAX_SOUNDFONT_BYTES } from '@shared/constants'

type SoundfontRefusal = 'missing' | 'unreadable' | 'too-large' | 'no-memory'

export type OpenedSoundfont =
  | { ok: true; file: FileHandle; size: number; name: string }
  | { ok: false; reason: SoundfontRefusal }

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
/** Loading takes about twice the file's size, and the old soundfont stays until it's done. */
const MEMORY_SHARE = 1 / 4

/** The bytes from `at` on; null if the file ends before all of them. */
const readAt = async (file: FileHandle, at: number, length: number): Promise<Uint8Array | null> => {
  const bytes = new Uint8Array(length)
  for (let done = 0; done < length;) {
    const { bytesRead } = await file.read(bytes, done, length - done, at + done)
    if (bytesRead === 0) return null
    done += bytesRead
  }
  return bytes
}

const startsLikeSoundfont = async (file: FileHandle): Promise<boolean> => {
  const header = await readAt(file, 0, HEADER_BYTES)
  if (!header) return false
  const text = String.fromCharCode(...header)
  return text.startsWith('RIFF') && text.endsWith('sfbk')
}

/**
 * Opens a file only if it's a regular one, not too large, and starts like a soundfont.
 * Whether the rest is sound is checked in the sandboxed page, which is where it's parsed.
 * The caller closes the file.
 */
export async function openSoundfont(path: string, totalMemory: number): Promise<OpenedSoundfont> {
  let file: FileHandle | null = null
  try {
    // Before opening it: opening a pipe would wait for someone to write to it.
    if (!(await stat(path)).isFile()) return { ok: false, reason: 'unreadable' }
    file = await open(path, 'r')
    const { size } = await file.stat()
    let reason: SoundfontRefusal | null = null
    if (size > MAX_SOUNDFONT_BYTES) reason = 'too-large'
    else if (size > totalMemory * MEMORY_SHARE) reason = 'no-memory'
    else if (!(await startsLikeSoundfont(file))) reason = 'unreadable'
    if (reason === null) return { ok: true, file, size, name: basename(path) }
    await file.close()
    return { ok: false, reason }
  } catch (error) {
    await file?.close().catch(() => undefined)
    const code = (error as NodeJS.ErrnoException).code
    return { ok: false, reason: code === 'ENOENT' ? 'missing' : 'unreadable' }
  }
}

/** The user's own soundfont if there is one and it can be opened, else the built-in one. */
export async function openChosenSoundfont(
  own: string | null,
  builtInPath: string,
  builtInOnly: boolean,
  totalMemory: number,
): Promise<
  | (Extract<OpenedSoundfont, { ok: true }> & {
      builtIn: boolean
      fellBack: 'missing' | 'unreadable' | null
    })
  | { ok: false; reason: 'missing' | 'unreadable' }
> {
  const simple = (reason: SoundfontRefusal): 'missing' | 'unreadable' =>
    reason === 'missing' ? 'missing' : 'unreadable'
  let fellBack: 'missing' | 'unreadable' | null = null
  if (own !== null && !builtInOnly) {
    const opened = await openSoundfont(own, totalMemory)
    if (opened.ok) return { ...opened, builtIn: false, fellBack }
    fellBack = simple(opened.reason)
  }
  const opened = await openSoundfont(builtInPath, totalMemory)
  if (opened.ok) return { ...opened, builtIn: true, fellBack }
  return { ok: false, reason: simple(opened.reason) }
}

/** More than are ever read at once; the page could stop halfway through some. */
const MAX_TRANSFERS = 4

type Transfer = { file: FileHandle; size: number; at: number }

/** Files being handed to the page piece by piece. The page knows them only by number. */
export const createTransfers = (
  chunkBytes: number,
): {
  /** Takes over the file, and closes it at the end. */
  start(file: FileHandle, size: number): number
  /** null when there is no more, or the file got shorter than it was. */
  next(id: number): Promise<Uint8Array | null>
  closeAll(): Promise<void>
} => {
  const transfers = new Map<number, Transfer>()
  let lastId = 0
  const end = async (id: number): Promise<void> => {
    const transfer = transfers.get(id)
    transfers.delete(id)
    await transfer?.file.close().catch(() => undefined)
  }
  return {
    start: (file, size) => {
      const [oldest] = transfers.keys()
      if (transfers.size >= MAX_TRANSFERS && oldest !== undefined) void end(oldest)
      transfers.set(++lastId, { file, size, at: 0 })
      return lastId
    },
    next: async (id) => {
      const transfer = transfers.get(id)
      if (!transfer) return null
      const from = transfer.at
      // Exactly the size that was checked, even if the file is growing.
      const length = Math.min(chunkBytes, transfer.size - from)
      transfer.at += length
      const bytes = await readAt(transfer.file, from, length).catch(() => null)
      if (bytes === null || transfer.at >= transfer.size) await end(id)
      return bytes
    },
    closeAll: async () => {
      await Promise.all([...transfers.keys()].map(end))
    },
  }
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
