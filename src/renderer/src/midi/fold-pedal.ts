// Notes last as long as they sound (D9), so a held pedal becomes longer notes.
import type { Song, SongNote } from './read-song'

type Hold = { down: number; up: number }

/** Each channel's holds, in order. A pedal never released holds to the last event. */
const holdsByChannel = (song: Song): Map<number, Hold[]> => {
  const byChannel = new Map<number, Hold[]>()
  for (const { channel, tick, down } of song.pedal) {
    const holds = byChannel.get(channel) ?? []
    byChannel.set(channel, holds)
    const last = holds.at(-1)
    const held = last?.up === Infinity
    if (down && !held) holds.push({ down: tick, up: Infinity })
    else if (!down && last && held) last.up = tick
  }
  for (const holds of byChannel.values()) {
    const last = holds.at(-1)
    if (last?.up === Infinity) last.up = song.lastTick
  }
  return byChannel
}

/** When the pedal held at `tick` comes up; `tick` itself when it isn't held. */
const releaseAfter = (holds: readonly Hold[], tick: number): number => {
  let lo = 0
  let hi = holds.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((holds[mid]?.down ?? Infinity) <= tick) lo = mid + 1
    else hi = mid
  }
  return Math.max(tick, holds[lo - 1]?.up ?? tick)
}

/**
 * Extends notes to the pedal's release, but never past the next start of the same
 * pitch. A note that already overlapped that start keeps its end, so the overlap is
 * still found and reported later. `extended` counts the notes that got longer.
 */
export const foldPedal = (song: Song): { notes: SongNote[]; extended: number } => {
  const holds = holdsByChannel(song)
  const notes = song.notes.map((n) => ({ ...n }))
  const byPitch = new Map<number, SongNote[]>()
  for (const note of notes) {
    const group = byPitch.get(note.pitch)
    if (group) group.push(note)
    else byPitch.set(note.pitch, [note])
  }
  let extended = 0
  for (const group of byPitch.values()) {
    group.sort((a, b) => a.startTick - b.startTick || a.endTick - b.endTick)
    group.forEach((note, i) => {
      const channel = song.parts[note.part]?.channel ?? -1
      const release = releaseAfter(holds.get(channel) ?? [], note.endTick)
      const end = Math.min(release, group[i + 1]?.startTick ?? Infinity)
      if (end <= note.endTick) return
      note.endTick = end
      extended++
    })
  }
  return { notes, extended }
}
