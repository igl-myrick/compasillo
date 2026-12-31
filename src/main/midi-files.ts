// Reading MIDI files. Main only moves bytes; the renderer makes sense of them.
import { readFile, stat } from 'fs/promises'
import { parse } from 'path'
import { MAX_MIDI_BYTES } from '@shared/constants'
import type { ImportDialogResult } from '@shared/ipc'

export const readMidiFile = async (path: string): Promise<ImportDialogResult> => {
  try {
    if ((await stat(path)).size > MAX_MIDI_BYTES) {
      const megabytes = MAX_MIDI_BYTES / 1024 / 1024
      return { ok: false, reason: 'io', message: `The file is larger than ${megabytes} MB.` }
    }
    return { ok: true, name: parse(path).name, bytes: await readFile(path) }
  } catch (e) {
    return { ok: false, reason: 'io', message: e instanceof Error ? e.message : String(e) }
  }
}
