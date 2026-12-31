// Main hands a soundfont over in pieces. They go straight into the one buffer that the
// synth then takes, so a large file is never in memory more often than needed.
import type { IpcChannels, PreloadApi } from '@shared/ipc'

export type SoundfontApi = Pick<
  PreloadApi,
  'readSoundfont' | 'chooseSoundfont' | 'readSoundfontChunk'
>

type Whole<T> = T extends { ok: true } ? Omit<T, 'transfer' | 'size'> & { bytes: ArrayBuffer } : T
export type ReceivedSoundfont = Whole<IpcChannels['audio:read-soundfont']['response']>
export type ChosenSoundfont = Whole<IpcChannels['soundfont:choose']['response']>

export const createSoundfontReceiver = (
  api: SoundfontApi,
): {
  /** The soundfont in the settings, or the built-in one. */
  read(builtIn: boolean): Promise<ReceivedSoundfont>
  /** Shows the dialog. */
  choose(): Promise<ChosenSoundfont>
} => {
  /** null if the file breaks off, or there isn't room for it. */
  const receive = async (transfer: number, size: number): Promise<ArrayBuffer | null> => {
    try {
      const whole = new Uint8Array(size)
      for (let at = 0; at < size;) {
        const piece = await api.readSoundfontChunk(transfer)
        if (!piece || piece.length === 0 || at + piece.length > size) return null
        whole.set(piece, at)
        at += piece.length
      }
      return whole.buffer
    } catch (error) {
      console.error("The soundfont couldn't be read.", error)
      return null
    }
  }

  const read = async (builtIn: boolean): Promise<ReceivedSoundfont> => {
    const opened = await api.readSoundfont(builtIn)
    if (!opened.ok) return opened
    const { transfer, size, ...about } = opened
    const bytes = await receive(transfer, size)
    if (bytes) return { ...about, bytes }
    if (opened.builtIn) return { ok: false, reason: 'unreadable' }
    const instead = await read(true)
    return instead.ok ? { ...instead, fellBack: 'unreadable' } : instead
  }

  return {
    read,
    choose: async () => {
      const opened = await api.chooseSoundfont()
      if (!opened.ok) return opened
      const bytes = await receive(opened.transfer, opened.size)
      return bytes ? { ok: true, name: opened.name, bytes } : { ok: false, reason: 'unreadable' }
    },
  }
}

// window.api is looked up at call time, so tests can import this file without it.
export const soundfontReceiver = createSoundfontReceiver({
  readSoundfont: (builtIn) => window.api.readSoundfont(builtIn),
  chooseSoundfont: () => window.api.chooseSoundfont(),
  readSoundfontChunk: (transfer) => window.api.readSoundfontChunk(transfer),
})
