import { create } from 'zustand'
import type { PreloadApi } from '@shared/ipc'
import type { SettingsView } from '@shared/settings-schema'
import { switchSoundfont, type AudioStatus } from '../../state/audio'
import { useSettingsStore } from '../../state/settings-store'

/** For this run only; neither is remembered. */
export const useSoundfontUiStore = create<{ busy: boolean; noticeDismissed: boolean }>()(() => ({
  busy: false,
  noticeDismissed: false,
}))

export type SoundfontDeps = {
  api: Pick<
    PreloadApi,
    'chooseSoundfont' | 'keepSoundfont' | 'useBuiltInSoundfont' | 'readSoundfont' | 'showError'
  >
  switchSoundfont: (bytes: ArrayBuffer) => Promise<boolean>
}

type Saved = SettingsView['soundfont']

export const createSoundfontActions = ({ api, switchSoundfont }: SoundfontDeps) => {
  /** One at a time, and any failure ends in the same message. */
  const attempt = async (work: () => Promise<boolean>): Promise<void> => {
    if (useSoundfontUiStore.getState().busy) return
    useSoundfontUiStore.setState({ busy: true })
    let ok = false
    try {
      ok = await work()
    } catch (error) {
      console.error('Changing the soundfont failed.', error)
    } finally {
      useSoundfontUiStore.setState({ busy: false })
    }
    if (!ok) await api.showError("This soundfont couldn't be loaded.")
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
        if (!file.ok) return file.reason === 'canceled'
        // Saved only once it has loaded, so a file that breaks the app isn't tried again.
        if (!(await switchSoundfont(file.bytes))) return false
        await save(() => api.keepSoundfont(), { name: file.name, missing: false })
        return true
      }),
    useBuiltIn: () =>
      attempt(async () => {
        const file = await api.readSoundfont(true)
        if (!file.ok || !(await switchSoundfont(file.bytes))) return false
        await save(() => api.useBuiltInSoundfont(), null)
        return true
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
    chooseSoundfont: () => window.api.chooseSoundfont(),
    keepSoundfont: () => window.api.keepSoundfont(),
    useBuiltInSoundfont: () => window.api.useBuiltInSoundfont(),
    readSoundfont: (builtIn) => window.api.readSoundfont(builtIn),
    showError: (message) => window.api.showError(message),
  },
  switchSoundfont,
})
export const chooseSoundfont = actions.choose
export const restoreBuiltInSoundfont = actions.useBuiltIn
