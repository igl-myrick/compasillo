import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SettingsPatch, SettingsView } from '@shared/settings-schema'
import { useAudioStore } from './audio'
import { applySettingsView, startSettingsSync, useSettingsStore } from './settings-store'
import { useViewStore } from './view-store'

const baseView: SettingsView = {
  recent: [],
  soundfontPath: null,
  grid: 'eighth',
  snap: true,
  auditionNotes: true,
  handSideBars: false,
  showcaseAutoplay: false,
}

const recentEntry = {
  path: '/a.cmps',
  title: 'A',
  openedAt: '2026-12-01T00:00:00.000Z',
  exists: true,
  displayPath: '/a.cmps',
}

let stop: (() => void) | null = null

beforeEach(() => {
  useViewStore.setState(useViewStore.getInitialState())
  useAudioStore.setState(useAudioStore.getInitialState())
  useSettingsStore.setState(useSettingsStore.getInitialState())
})

afterEach(() => {
  stop?.()
  stop = null
})

/** A fake updateSettings that records each patch and answers with the given view. */
const fakeApi = (reply: SettingsView = baseView) => {
  const sent: SettingsPatch[] = []
  return {
    sent,
    api: {
      updateSettings: (patch: SettingsPatch) => {
        sent.push(patch)
        return Promise.resolve(reply)
      },
    },
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('applySettingsView', () => {
  it('sets the grid, snap and preview audio', () => {
    useViewStore.getState().setNewNoteTicks(720)
    applySettingsView({
      ...baseView,
      grid: 'quarter',
      snap: false,
      auditionNotes: false,
      handSideBars: true,
      showcaseAutoplay: true,
      recent: [recentEntry],
    })
    expect(useViewStore.getState().grid).toBe('quarter')
    expect(useViewStore.getState().snap).toBe(false)
    expect(useViewStore.getState().newNoteTicks).toBe(720)
    expect(useAudioStore.getState().previewNotes).toBe(false)
    expect(useSettingsStore.getState().handSideBars).toBe(true)
    expect(useSettingsStore.getState().showcaseAutoplay).toBe(true)
    expect(useSettingsStore.getState().recent).toEqual([recentEntry])
  })
})

describe('startSettingsSync', () => {
  it('sends only the field that changed', () => {
    const { api, sent } = fakeApi()
    stop = startSettingsSync(api)
    useViewStore.getState().setGrid('16th')
    useViewStore.getState().toggleSnap()
    useAudioStore.getState().togglePreview()
    useSettingsStore.getState().setHandSideBars(true)
    useSettingsStore.getState().setShowcaseAutoplay(true)
    expect(sent).toEqual([
      { grid: '16th' },
      { snap: false },
      { auditionNotes: false },
      { handSideBars: true },
      { showcaseAutoplay: true },
    ])
  })

  it('changing the new-note length, zoom or anything else sends nothing', () => {
    const { api, sent } = fakeApi()
    stop = startSettingsSync(api)
    useViewStore.getState().setNewNoteTicks(960)
    useViewStore.getState().setGrid('eighth')
    expect(sent).toEqual([])
  })

  it('applying a view from main sends nothing back', () => {
    const { api, sent } = fakeApi()
    stop = startSettingsSync(api)
    applySettingsView({ ...baseView, grid: 'half', snap: false })
    expect(sent).toEqual([])
  })

  it('takes the recent list from main’s answer', async () => {
    const { api } = fakeApi({ ...baseView, recent: [recentEntry] })
    stop = startSettingsSync(api)
    useViewStore.getState().setGrid('half')
    await flush()
    expect(useSettingsStore.getState().recent).toEqual([recentEntry])
  })

  it('stops sending once stopped', () => {
    const { api, sent } = fakeApi()
    startSettingsSync(api)()
    useViewStore.getState().setGrid('half')
    expect(sent).toEqual([])
  })
})
