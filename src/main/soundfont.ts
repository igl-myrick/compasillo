import { readFile } from 'fs/promises'
import { basename, join } from 'path'
import { DEFAULT_SOUNDFONT_FILE } from '@shared/constants'
import type { IpcChannels } from '@shared/ipc'

export type ReadSoundfontResult = IpcChannels['audio:read-soundfont']['response']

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

export async function readSoundfont(path: string): Promise<ReadSoundfontResult> {
  try {
    const buffer = await readFile(path)
    // Node may hand back a slice of a pooled ArrayBuffer; copy so the renderer
    // gets exactly the file's bytes.
    const bytes = new Uint8Array(buffer).buffer
    return { ok: true, bytes, name: basename(path) }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    return { ok: false, reason: code === 'ENOENT' ? 'missing' : 'unreadable' }
  }
}
