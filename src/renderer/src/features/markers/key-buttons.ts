// The key editor's grid (UI_SPEC §7.4): 13 keys around the circle of fifths. A 7-sharp
// or 7-flat key (only from an import) is kept as a 14th button, relabeled with the
// mode like the rest, so the same index is always the relative key.
import { TONICS } from '@shared/project-schema'
import { keySignature } from '../../model/keys'
import type { Key } from '../../model/types'
import { KEY_CHOICES } from '../../render/music-text'

export type KeyButton = { tonic: string; signature: number; extra: boolean }

export const keyButtons = (mode: 'major' | 'minor', current: Key | null): KeyButton[] => {
  const buttons = KEY_CHOICES[mode].map((k) => ({ ...k, extra: false }))
  const signature = current ? keySignature(current) : 0
  if (Math.abs(signature) === 7) {
    // TONICS lists each mode from 7 flats (index 0) to 7 sharps (index 14).
    const tonic = TONICS[mode][signature + 7]
    if (tonic) buttons.push({ tonic, signature, extra: true })
  }
  return buttons
}
