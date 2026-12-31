import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SettingsView } from '@shared/settings-schema'
import { useAudioStore } from '../../state/audio'
import { useSettingsStore } from '../../state/settings-store'
import {
  createSoundfontActions,
  soundfontNotice,
  useSoundfontUiStore,
  type SoundfontDeps,
} from './choose-soundfont'

const bytes = new ArrayBuffer(8)
const viewWith = (soundfont: SettingsView['soundfont']): SettingsView => ({
  recent: [],
  soundfont,
  grid: 'eighth',
  snap: true,
  auditionNotes: true,
  handSideBars: false,
  showcaseAutoplay: false,
})

const setup = (over: Partial<SoundfontDeps['api']> = {}, loads = true) => {
  const chooseSoundfont = vi.fn<SoundfontDeps['api']['chooseSoundfont']>(() =>
    Promise.resolve({ ok: true, bytes, name: 'Grand.sf2' }),
  )
  const keepSoundfont = vi.fn(() =>
    Promise.resolve(viewWith({ name: 'Grand.sf2', missing: false })),
  )
  const useBuiltInSoundfont = vi.fn(() => Promise.resolve(viewWith(null)))
  const readSoundfont = vi.fn<SoundfontDeps['api']['readSoundfont']>(() =>
    Promise.resolve({ ok: true, bytes, name: 'p.sf3', builtIn: true, fellBack: null }),
  )
  const showError = vi.fn(() => Promise.resolve())
  const switchSoundfont = vi.fn(() => Promise.resolve(loads))
  const api = {
    chooseSoundfont,
    keepSoundfont,
    useBuiltInSoundfont,
    readSoundfont,
    showError,
    ...over,
  }
  return {
    actions: createSoundfontActions({ api, switchSoundfont }),
    chooseSoundfont,
    keepSoundfont,
    useBuiltInSoundfont,
    readSoundfont,
    showError,
    switchSoundfont,
  }
}

beforeEach(() => {
  useAudioStore.setState(useAudioStore.getInitialState())
  useSettingsStore.setState(useSettingsStore.getInitialState())
  useSoundfontUiStore.setState(useSoundfontUiStore.getInitialState())
})

describe('choosing a soundfont', () => {
  it('keeps the file only once it has loaded', async () => {
    const t = setup()
    t.switchSoundfont.mockImplementation(() => {
      expect(t.keepSoundfont).not.toHaveBeenCalled()
      expect(useSoundfontUiStore.getState().busy).toBe(true)
      return Promise.resolve(true)
    })
    await t.actions.choose()
    expect(t.keepSoundfont).toHaveBeenCalledTimes(1)
    expect(useSettingsStore.getState().soundfont).toEqual({ name: 'Grand.sf2', missing: false })
    expect(useSoundfontUiStore.getState().busy).toBe(false)
    expect(t.showError).not.toHaveBeenCalled()
  })

  it('says so when it cannot be loaded, and keeps nothing', async () => {
    for (const t of [
      setup({}, false),
      setup({ chooseSoundfont: () => Promise.resolve({ ok: false, reason: 'unreadable' }) }),
      setup({ chooseSoundfont: () => Promise.reject(new Error('gone')) }),
    ]) {
      await t.actions.choose()
      expect(t.showError.mock.calls).toEqual([["This soundfont couldn't be loaded."]])
      expect(t.keepSoundfont).not.toHaveBeenCalled()
      expect(useSoundfontUiStore.getState().busy).toBe(false)
    }
  })

  it('says why when the file is too large for the app or the computer', async () => {
    for (const [reason, message] of [
      ['too-large', 'This soundfont is too large. It must be under 2 GB.'],
      ['no-memory', "This computer doesn't have enough memory for this soundfont."],
    ] as const) {
      const t = setup({ chooseSoundfont: () => Promise.resolve({ ok: false, reason }) })
      await t.actions.choose()
      expect(t.showError.mock.calls).toEqual([[message]])
    }
  })

  it('does nothing when canceled', async () => {
    const t = setup({ chooseSoundfont: () => Promise.resolve({ ok: false, reason: 'canceled' }) })
    await t.actions.choose()
    expect(t.switchSoundfont).not.toHaveBeenCalled()
    expect(t.showError).not.toHaveBeenCalled()
  })

  it('ignores a second try while one is going', async () => {
    const t = setup()
    await Promise.all([t.actions.choose(), t.actions.choose(), t.actions.useBuiltIn()])
    expect(t.chooseSoundfont).toHaveBeenCalledTimes(1)
    expect(t.useBuiltInSoundfont).not.toHaveBeenCalled()
  })

  it('a choice that cannot be saved still holds for now', async () => {
    const t = setup({ keepSoundfont: () => Promise.reject(new Error('read-only')) })
    await t.actions.choose()
    expect(useSettingsStore.getState().soundfont).toEqual({ name: 'Grand.sf2', missing: false })
    expect(t.showError).not.toHaveBeenCalled()
  })
})

describe('going back to the built-in soundfont', () => {
  it('loads it, then forgets the other', async () => {
    useSettingsStore.setState({ soundfont: { name: 'Grand.sf2', missing: true } })
    const t = setup()
    await t.actions.useBuiltIn()
    expect(t.readSoundfont).toHaveBeenCalledWith(true)
    expect(t.useBuiltInSoundfont).toHaveBeenCalledTimes(1)
    expect(useSettingsStore.getState().soundfont).toBeNull()
  })
})

describe('soundfontNotice', () => {
  const own = { name: 'Grand.sf2', missing: false }

  it('knows about a missing file before any sound is loaded', () => {
    expect(soundfontNotice({ ...own, missing: true }, 'idle', null)).toBe(
      "Your soundfont wasn't found. Using the built-in piano.",
    )
    expect(soundfontNotice(own, 'idle', null)).toBeNull()
    expect(soundfontNotice(null, 'idle', null)).toBeNull()
  })

  it('then goes by what was loaded', () => {
    expect(soundfontNotice(own, 'ready', 'unreadable')).toBe(
      "Your soundfont couldn't be read. Using the built-in piano.",
    )
    // Deleted while in use: it still plays.
    expect(soundfontNotice({ ...own, missing: true }, 'ready', null)).toBeNull()
  })
})
