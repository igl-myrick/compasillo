// The settings file. Main is its only reader and writer; the renderer sees it through
// the settings IPC channels.
import { readFile } from 'fs/promises'
import { sep } from 'path'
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
  /** Moves the path to the top of the recent list, keeping the newest ten. */
  addRecent(path: string, title: string): Promise<void>
  removeRecent(path: string): Promise<void>
}

export type SettingsDeps = {
  now(): Date
  exists(path: string): boolean
  home: string
}

const shortTitle = (title: string): string =>
  title.length > MAX_RECENT_TITLE ? `${title.slice(0, MAX_RECENT_TITLE - 1)}…` : title

const readSettings = async (file: string): Promise<Settings> => {
  try {
    return parseSettings(JSON.parse(await readFile(file, 'utf8')) as unknown)
  } catch {
    // Missing or not JSON: start from the defaults. The next change rewrites the file.
    return parseSettings(undefined)
  }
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
  let settings = await readSettings(file)
  // Writes go one after another, each with the latest settings, so two quick changes
  // can't finish out of order and leave the older one on disk.
  let writing: Promise<void> = Promise.resolve()

  const change = (next: Settings): Promise<void> => {
    settings = next
    const write = writing.then(() =>
      writeFileAtomic(file, `${JSON.stringify(settings, null, 2)}\n`),
    )
    // A failed write shouldn't block the ones after it; the caller still sees the error.
    writing = write.catch(() => undefined)
    return write
  }

  return {
    get: () => settings,
    view: () => ({
      ...settings,
      recent: settings.recent.map((entry) => ({
        ...entry,
        exists: deps.exists(entry.path),
        displayPath: displayPath(entry.path, deps.home),
      })),
    }),
    update: (patch) => change({ ...settings, ...patch }),
    addRecent: (path, title) =>
      change({
        ...settings,
        recent: [
          { path, title: shortTitle(title), openedAt: deps.now().toISOString() },
          ...settings.recent.filter((entry) => entry.path !== path),
        ].slice(0, RECENT_LIMIT),
      }),
    removeRecent: (path) =>
      change({ ...settings, recent: settings.recent.filter((entry) => entry.path !== path) }),
  }
}
