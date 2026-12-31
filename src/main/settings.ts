// The settings file. Main is its only reader and writer; the renderer sees it through
// the settings IPC channels.
import { readFile } from 'fs/promises'
import { basename, sep } from 'path'
import {
  MAX_RECENT_TITLE,
  RECENT_LIMIT,
  parseSettings,
  type Settings,
  type SettingsPatch,
  type SettingsView,
} from '@shared/settings-schema'
import { writeFileAtomic } from './files'

export interface SettingsStore {
  get(): Settings
  /** The recent list as the start screen shows it. */
  view(): SettingsView
  update(patch: SettingsPatch): Promise<void>
  /**
   * Puts the path at the top of the recent list, in place of any entry for the same
   * file, keeping the newest ten.
   */
  addRecent(path: string, title: string): Promise<void>
  removeRecent(path: string): Promise<void>
  /** null goes back to the built-in one. */
  setSoundfont(path: string | null): Promise<void>
}

export type SettingsDeps = {
  now(): Date
  exists(path: string): boolean
  /** The file a path leads to, through any links; the path itself when it can't be read. */
  realPath(path: string): string
  home: string
}

const shortTitle = (title: string): string =>
  title.length > MAX_RECENT_TITLE ? `${title.slice(0, MAX_RECENT_TITLE - 1)}…` : title

/** Rejects only when the file is there but can't be read, e.g. another program has it locked. */
const readSettings = async (file: string): Promise<Settings> => {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return parseSettings(undefined)
    throw e
  }
  try {
    // Some text editors save a byte-order mark, which JSON doesn't allow.
    return parseSettings(JSON.parse(text.replace(/^\uFEFF/, '')) as unknown)
  } catch {
    // Not JSON: start from the defaults. The next change rewrites the file.
    return parseSettings(undefined)
  }
}

// Virus scanners and backup tools lock a file only for a moment.
const READ_TRIES = 5
const READ_WAIT_MS = 60

const readSettingsPatiently = async (file: string): Promise<Settings | null> => {
  for (let i = 0; i < READ_TRIES; i++) {
    if (i > 0) await new Promise((done) => setTimeout(done, READ_WAIT_MS))
    try {
      return await readSettings(file)
    } catch {
      // Try again.
    }
  }
  return null
}

/** Shows the home folder as "~", the way people recognize their own folders. */
export const displayPath = (path: string, home: string): string => {
  const prefix = home.endsWith(sep) ? home : home + sep
  return home && path.startsWith(prefix) ? `~${sep}${path.slice(prefix.length)}` : path
}

export const createSettingsStore = async (
  file: string,
  deps: SettingsDeps,
): Promise<SettingsStore> => {
  const read = await readSettingsPatiently(file)
  let settings = read ?? parseSettings(undefined)
  // While the file can't be read, this session's changes wait here instead of
  // overwriting settings nobody has seen. They are applied on top once it can be.
  let waiting: ((s: Settings) => Settings)[] | null = read ? null : []
  // Writes go one after another, each with the latest settings, so two quick changes
  // can't finish out of order and leave the older one on disk.
  let writing: Promise<void> = Promise.resolve()

  const catchUp = async (): Promise<void> => {
    if (!waiting) return
    const saved = await readSettings(file)
    settings = waiting.reduce((s, apply) => apply(s), saved)
    waiting = null
  }

  const change = (apply: (s: Settings) => Settings): Promise<void> => {
    settings = apply(settings)
    waiting?.push(apply)
    const write = writing.then(async () => {
      await catchUp()
      await writeFileAtomic(file, `${JSON.stringify(settings, null, 2)}\n`)
    })
    // A failed write shouldn't block the ones after it; the caller still sees the error.
    writing = write.catch(() => undefined)
    return write
  }

  return {
    get: () => settings,
    view: () => {
      const { soundfontPath, ...shown } = settings
      return {
        ...shown,
        soundfont:
          soundfontPath === null
            ? null
            : { name: basename(soundfontPath), missing: !deps.exists(soundfontPath) },
        recent: settings.recent.map((entry) => ({
          ...entry,
          exists: deps.exists(entry.path),
          displayPath: displayPath(entry.path, deps.home),
        })),
      }
    },
    update: (patch) => change((s) => ({ ...s, ...patch })),
    addRecent: (path, title) => {
      const entry = { path, title: shortTitle(title), openedAt: deps.now().toISOString() }
      const file = deps.realPath(path)
      const isOther = (e: { path: string }): boolean =>
        e.path !== path && deps.realPath(e.path) !== file
      return change((s) => ({
        ...s,
        recent: [entry, ...s.recent.filter(isOther)].slice(0, RECENT_LIMIT),
      }))
    },
    removeRecent: (path) =>
      change((s) => ({ ...s, recent: s.recent.filter((entry) => entry.path !== path) })),
    setSoundfont: (path) => change((s) => ({ ...s, soundfontPath: path })),
  }
}
