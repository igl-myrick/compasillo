// What the user reads when a file can't be opened or saved (UI_SPEC §11). The system's
// own message, when there is one, goes in the dialog's detail line.
import type { ReadError } from '../../midi/read-song'
import type { LoadErrorCode } from '../../model/persistence'

export const IO_OPEN_MESSAGE = "This file couldn't be opened."
export const SAVE_FAILED_MESSAGE = "This file couldn't be saved."

export const loadErrorMessage = (code: LoadErrorCode, appName: string): string => {
  switch (code) {
    case 'wrong-format':
      return `This file isn't a ${appName} project.`
    case 'newer-version':
      return `This project was made with a newer version of ${appName}.`
    case 'not-json':
    case 'invalid':
    case 'broken-invariant':
      return IO_OPEN_MESSAGE
  }
}

export const importErrorMessage = (error: ReadError): string =>
  error === 'no-notes'
    ? 'This MIDI file has no notes to import.'
    : "This MIDI file couldn't be read."
