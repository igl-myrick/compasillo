// The single source of the app's identity. package.json (productName) and
// identity.json are shared with the CommonJS electron-builder config.
import { productName } from '../../package.json'
import { appId, projectExtension } from './identity.json'

export const APP_NAME: string = productName
export const APP_ID: string = appId

/** Without the leading dot. */
export const PROJECT_EXTENSION: string = projectExtension

/** Identifies project files by content. Permanent: never changes with the app name. */
export const PROJECT_FORMAT_ID = 'compasillo-project' as const

/** Ticks per quarter note for all stored musical time. */
export const PPQ = 480 as const

/** The project file schema version this build writes. */
export const CURRENT_SCHEMA_VERSION = 1 as const

/** MIDI pitch range of each keyboard layout, inclusive. */
export const LAYOUT_RANGES = {
  61: { low: 36, high: 96 },
  88: { low: 21, high: 108 },
  128: { low: 0, high: 127 },
} as const satisfies Record<61 | 88 | 128, { low: number; high: number }>

export const METER_DENOMINATORS = [2, 4, 8, 16] as const

/** Inclusive [min, max] ranges. */
export const LIMITS = {
  velocity: [1, 127],
  bpm: [10, 400],
  numerator: [1, 31],
  groupCount: [2, 8],
  groupSize: [1, 31],
  fallSeconds: [1, 10],
} as const

export const DEFAULT_VELOCITY = 80

export const BACKGROUND_PRESETS = ['midnight', 'solid', 'dusk', 'deepSea', 'ember'] as const
export const DEFAULT_BACKGROUND = 'midnight'

/** Lowercase #rrggbb. Commands normalize case before storing. */
export const HEX_COLOR = /^#[0-9a-f]{6}$/

/**
 * The length cap: no tick, including a note's end, may exceed this. It is the
 * largest delta time a MIDI file can store (a 28-bit variable-length quantity), so
 * export never has to split a gap. About 77 hours at 120 BPM.
 */
export const MAX_TICK = 2 ** 28 - 1

/** The bundled default soundfont, in `resources/soundfonts/`. Read by main only. */
export const DEFAULT_SOUNDFONT_FILE = 'YDP-GrandPiano-20160804.sf3'

/** MIDI file extensions, without the leading dot. */
export const MIDI_EXTENSIONS = ['mid', 'midi'] as const

/** Far beyond any piano piece; a larger file isn't worth reading into memory. */
export const MAX_MIDI_BYTES = 64 * 1024 * 1024

/** Soundfont file extensions, without the leading dot. */
export const SOUNDFONT_EXTENSIONS = ['sf2', 'sf3'] as const

/** Electron allows no buffer of 2 GB, only a little less; the synth needs the file in one. */
export const MAX_SOUNDFONT_BYTES = (2048 - 16) * 1024 * 1024

/** Soundfonts go to the page in pieces of this size, so there's never a second full copy. */
export const SOUNDFONT_CHUNK_BYTES = 16 * 1024 * 1024

/** The grid values (D7), coarsest first. The grid model and the settings file share them. */
export const GRID_IDS = [
  'whole',
  'half',
  'half-triplet',
  'quarter',
  'quarter-triplet',
  'eighth',
  'eighth-triplet',
  '16th',
  '16th-triplet',
  '32nd',
  '32nd-triplet',
  '64th',
  '64th-triplet',
] as const

/** The longest file path accepted over IPC or from the settings file. */
export const MAX_PATH_LENGTH = 4096

/** The title of an arrangement whose title is blank, and of its file. */
export const DEFAULT_TITLE = 'Untitled'
