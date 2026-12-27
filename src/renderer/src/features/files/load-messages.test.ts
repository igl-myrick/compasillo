import { describe, expect, it } from 'vitest'
import {
  IO_OPEN_MESSAGE,
  SAVE_FAILED_MESSAGE,
  importErrorMessage,
  loadErrorMessage,
} from './load-messages'

describe('loadErrorMessage (UI_SPEC §11)', () => {
  it('names the app for a file that is not a project', () => {
    expect(loadErrorMessage('wrong-format', 'X')).toBe("This file isn't a X project.")
  })
  it('names the app for a newer file', () => {
    expect(loadErrorMessage('newer-version', 'X')).toBe(
      'This project was made with a newer version of X.',
    )
  })
  it.each(['not-json', 'invalid', 'broken-invariant'] as const)(
    '%s reads as a file that could not be opened',
    (code) => {
      expect(loadErrorMessage(code, 'X')).toBe("This file couldn't be opened.")
    },
  )
  it('says why a MIDI file was refused', () => {
    expect(importErrorMessage('unreadable')).toBe("This MIDI file couldn't be read.")
    expect(importErrorMessage('no-notes')).toBe('This MIDI file has no notes to import.')
  })
  it('has the I/O messages', () => {
    expect(IO_OPEN_MESSAGE).toBe("This file couldn't be opened.")
    expect(SAVE_FAILED_MESSAGE).toBe("This file couldn't be saved.")
  })
})
