import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addNotes } from '../../model/commands/notes'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import { showcaseTimeline } from '../../render/showcase-timeline'
import { startArrangement } from '../../state/document-store'
import { performEdit } from '../../state/editing'
import { playback, usePlaybackStore } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { useSettingsStore } from '../../state/settings-store'
import { useUiStore } from '../../state/ui-store'

const close = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('../files/app-file-actions', () => ({ fileActions: { close } }))
// No sound and no soundfont: Showcase only has to start and stop playback.
vi.mock('../../state/audio', async (original) => {
  const { createSilentEngine } = await import('../../audio/silent-engine')
  const engine = createSilentEngine()
  return {
    ...(await original<typeof import('../../state/audio')>()),
    playbackEngine: () => Promise.resolve(engine),
  }
})
const { continueInEditor, leaveShowcase, openShowcase } = await import('./open-showcase')

const setFullScreen = vi.fn()
const ui = () => useUiStore.getState()
const start = (): number => {
  const { project } = useProjectStore.getState()
  if (!project) throw new Error('no project')
  return showcaseTimeline(project).startTick
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  vi.stubGlobal('window', { api: { setFullScreen } })
  startArrangement(createProject({}, sequentialIds('p')))
  const trackId = useProjectStore.getState().project?.tracks[0]?.id ?? ''
  performEdit(addNotes, {
    trackId,
    notes: [{ pitch: 60, startTick: 0, durationTicks: 9600, velocity: 80, hand: null }],
  })
})
afterEach(() => {
  ui().setFullScreen(false)
  ui().setScreen('start')
  useSettingsStore.getState().setShowcaseAutoplay(false)
  playback.reset()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('openShowcase', () => {
  it('waits at the beginning, before the first note', () => {
    playback.seek(960)
    openShowcase('editor')
    expect(ui().screen).toBe('showcase')
    expect(start()).toBeLessThan(0)
    expect(playback.positionTick()).toBe(start())
    expect(usePlaybackStore.getState().status).toBe('stopped')
  })

  it('or at the playhead, with the beginning still in reach', () => {
    playback.seek(3840)
    openShowcase('editor', 'playhead')
    expect(playback.positionTick()).toBe(3840)
    playback.toStart()
    expect(playback.positionTick()).toBe(start())
  })

  it('plays at once with auto-play on', async () => {
    useSettingsStore.getState().setShowcaseAutoplay(true)
    openShowcase('editor')
    await settled()
    expect(usePlaybackStore.getState().status).toBe('playing')
  })

  it('does nothing without an arrangement', () => {
    useProjectStore.getState().closeProject()
    openShowcase('editor')
    expect(ui().screen).toBe('editor')
  })
})

describe('leaveShowcase', () => {
  it('stops and puts the Editor’s playhead back', async () => {
    playback.seek(960)
    openShowcase('editor')
    await playback.play()
    leaveShowcase()
    expect(ui().screen).toBe('editor')
    expect(usePlaybackStore.getState().status).toBe('stopped')
    expect(playback.positionTick()).toBe(960)
    // The Editor's own beginning again.
    playback.toStart()
    expect(playback.positionTick()).toBe(0)
  })

  it('leaves full screen only if it was entered in Showcase', () => {
    openShowcase('editor')
    ui().setFullScreen(true)
    leaveShowcase()
    expect(setFullScreen).toHaveBeenCalledWith(false)
    setFullScreen.mockClear()
    openShowcase('editor')
    leaveShowcase()
    expect(setFullScreen).not.toHaveBeenCalled()
  })

  it('leaves full screen even if entering it hasn’t been reported yet', () => {
    // macOS reports it only once its animation is over.
    openShowcase('editor')
    leaveShowcase()
    expect(setFullScreen).toHaveBeenCalledWith(false)
  })

  it('from the start screen, closes the arrangement and stays if that is canceled', () => {
    openShowcase('start')
    leaveShowcase()
    expect(close).toHaveBeenCalledTimes(1)
    expect(ui().screen).toBe('showcase')
  })
})

it('continueInEditor stops and starts the Editor from the beginning', async () => {
  openShowcase('start')
  await playback.play()
  continueInEditor()
  expect(ui().screen).toBe('editor')
  expect(usePlaybackStore.getState().status).toBe('stopped')
  expect(playback.positionTick()).toBe(0)
  expect(close).not.toHaveBeenCalled()
})

it('another arrangement opening over Showcase gets the Editor’s range', () => {
  openShowcase('editor')
  startArrangement(createProject({}, sequentialIds('q')))
  playback.toStart()
  expect(ui().screen).toBe('editor')
  expect(playback.positionTick()).toBe(0)
})
