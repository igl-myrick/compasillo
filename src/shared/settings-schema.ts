// The app's settings file, kept by main in the user-data folder. It is not a project
// file: nothing here travels with an arrangement.
import { z } from 'zod'
import { GRID_IDS, MAX_PATH_LENGTH } from './constants'

export const RECENT_LIMIT = 10

type GridId = (typeof GRID_IDS)[number]

export type RecentEntry = { path: string; title: string; openedAt: string }

export type Settings = {
  recent: RecentEntry[]
  /** The user's own soundfont; null for the built-in one. */
  soundfontPath: string | null
  grid: GridId
  snap: boolean
  auditionNotes: boolean
  handSideBars: boolean
  /** Showcase starts playing as soon as it opens. */
  showcaseAutoplay: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  recent: [],
  soundfontPath: null,
  grid: 'eighth',
  snap: true,
  auditionNotes: true,
  handSideBars: false,
  showcaseAutoplay: false,
}

/** Recent titles are only shown in the list; a longer one is shortened when added. */
export const MAX_RECENT_TITLE = 500

const recentEntrySchema = z.object({
  path: z.string().min(1).max(MAX_PATH_LENGTH),
  title: z.string().max(MAX_RECENT_TITLE),
  openedAt: z.iso.datetime(),
})

const gridSchema = z.enum(GRID_IDS)

/**
 * Each field falls back to its default on its own, so one bad value (a hand edit, a
 * file from a newer version) never resets the rest.
 */
const settingsSchema = z.object({
  recent: z
    .array(z.unknown())
    .catch([])
    .transform((items) =>
      items
        .flatMap((item) => {
          const parsed = recentEntrySchema.safeParse(item)
          return parsed.success ? [parsed.data] : []
        })
        .slice(0, RECENT_LIMIT),
    ),
  soundfontPath: z
    .string()
    .min(1)
    .max(MAX_PATH_LENGTH)
    .nullable()
    .catch(DEFAULT_SETTINGS.soundfontPath),
  grid: gridSchema.catch(DEFAULT_SETTINGS.grid),
  snap: z.boolean().catch(DEFAULT_SETTINGS.snap),
  auditionNotes: z.boolean().catch(DEFAULT_SETTINGS.auditionNotes),
  handSideBars: z.boolean().catch(DEFAULT_SETTINGS.handSideBars),
  showcaseAutoplay: z.boolean().catch(DEFAULT_SETTINGS.showcaseAutoplay),
})

/** Never throws. */
export const parseSettings = (raw: unknown): Settings => {
  const parsed = settingsSchema.safeParse(raw)
  return parsed.success ? parsed.data : { ...DEFAULT_SETTINGS, recent: [] }
}

export type SettingsPatch = Partial<
  Pick<Settings, 'grid' | 'snap' | 'auditionNotes' | 'handSideBars' | 'showcaseAutoplay'>
>

/**
 * What the renderer may change. The recent list and the soundfont are main's to set.
 * A field sent as undefined is dropped, so spreading the patch never clears a setting.
 */
export const settingsPatchSchema = z
  .strictObject({
    grid: gridSchema.optional(),
    snap: z.boolean().optional(),
    auditionNotes: z.boolean().optional(),
    handSideBars: z.boolean().optional(),
    showcaseAutoplay: z.boolean().optional(),
  })
  .transform(
    (patch): SettingsPatch =>
      Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== undefined),
      ) as SettingsPatch,
  )

export type SettingsView = Omit<Settings, 'recent' | 'soundfontPath'> & {
  /** The user's own soundfont, by name only; null for the built-in one. */
  soundfont: { name: string; missing: boolean } | null
  recent: (RecentEntry & { exists: boolean; displayPath: string })[]
}
