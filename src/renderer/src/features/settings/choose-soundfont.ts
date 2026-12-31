import { create } from 'zustand'
import type { PreloadApi } from '@shared/ipc'
import type { SettingsView } from '@shared/settings-schema'
import { switchSoundfont, type AudioStatus } from '../../state/audio'
import {
  soundfontReceiver,
  type ChosenSoundfont,
  type ReceivedSoundfont,
} from '../../state/receive-soundfont'
import { useSettingsStore } from '../../state/settings-store'

/** For this run only; neither is remembered. */
export const useSoundfontUiStore = create<{ busy: boolean; noticeDismissed: boolean }>()(() => ({
  busy: false,
  noticeDismissed: false,
}))

export type SoundfontDeps = {
  api: Pick<PreloadApi, 'keepSoundfont' | 'useBuiltInSoundfont' | 'showError'> & {
    chooseSoundfont(): Promise<ChosenSoundfont>
    readSoundfont(builtIn: boolean): Promise<ReceivedSoundfont>
  }
  switchSoundfont: (bytes: ArrayBuffer) => Promise<boolean>
}

type Saved = SettingsView['soundfont']

const UNUSABLE = "This soundfont couldn't be loaded."
const REFUSALS = {
  unreadable: UNUSABLE,
  'too-large': 'This soundfont is too large. It must be under 2 GB.',
  'no-memory': "This computer doesn't have enough memory for this soundfont.",
} as const

export const createSoundfontActions = ({ api, switchSoundfont }: SoundfontDeps) => {
  /** One at a time. The work gives what to tell the user, or null when there's nothing. */
  const attempt = async (work: () => Promise<string | null>): Promise<void> => {
    if (useSoundfontUiStore.getState().busy) return
    useSoundfontUiStore.setState({ busy: true })
    let message: string | null = UNUSABLE
    try {
      message = await work()
    } catch (error) {
      console.error('Changing the soundfont failed.', error)
    } finally {
      useSoundfontUiStore.setState({ busy: false })
    }
    if (message !== null) await api.showError(message)
  }

  /** `otherwise` stands in when the settings can't be saved: the sound did change. */
  const save = async (write: () => Promise<SettingsView>, otherwise: Saved): Promise<void> => {
    let soundfont = otherwise
    try {
      soundfont = (await write()).soundfont
    } catch (error) {
      console.error("The choice of soundfont couldn't be saved.", error)
    }
    useSettingsStore.setState({ soundfont })
  }

  return {
    choose: () =>
      attempt(async () => {
        const file = await api.chooseSoundfont()
        if (!file.ok) return file.reason === 'canceled' ? null : REFUSALS[file.reason]
        // Saved only once it has loaded, so a file that breaks the app isn't tried again.
        if (!(await switchSoundfont(file.bytes))) return UNUSABLE
        await save(() => api.keepSoundfont(), { name: file.name, missing: false })
        return null
      }),
    useBuiltIn: () =>
      attempt(async () => {
        const file = await api.readSoundfont(true)
        if (!file.ok || !(await switchSoundfont(file.bytes))) return UNUSABLE
        await save(() => api.useBuiltInSoundfont(), null)
        return null
      }),
  }
}

/** What to say when the built-in soundfont plays instead of the user's own, if it does. */
export const soundfontNotice = (
  own: Saved,
  status: AudioStatus,
  problem: 'missing' | 'unreadable' | null,
): string | null => {
  if (own === null) return null
  // Before anything is loaded, only main's look at the file is known.
  const loaded = status !== 'idle' && status !== 'loading'
  const why = problem ?? (!loaded && own.missing ? 'missing' : null)
  if (why === null) return null
  return why === 'missing'
    ? "Your soundfont wasn't found. Using the built-in piano."
    : "Your soundfont couldn't be read. Using the built-in piano."
}

// window.api is looked up at call time, so tests can import this file without it.
const actions = createSoundfontActions({
  api: {
    chooseSoundfont: () => soundfontReceiver.choose(),
    keepSoundfont: () => window.api.keepSoundfont(),
    useBuiltInSoundfont: () => window.api.useBuiltInSoundfont(),
    readSoundfont: (builtIn) => soundfontReceiver.read(builtIn),
    showError: (message) => window.api.showError(message),
  },
  switchSoundfont,
})
export const chooseSoundfont = actions.choose
export const restoreBuiltInSoundfont = actions.useBuiltIn
