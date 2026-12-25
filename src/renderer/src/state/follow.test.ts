import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import { liveView, settleView, stopFollowing, useFollowStore } from './follow'
import { playback, usePlaybackStore } from './playback'
import { useProjectStore } from './project-store'
import { useViewStore } from './view-store'

let tick = 0
const start = (): void => {
  usePlaybackStore.setState({ status: 'playing' })
}
const stop = (): void => {
  usePlaybackStore.setState({ status: 'stopped' })
}
const stored = (): number => useViewStore.getState().scrollTick

beforeEach(() => {
  const project = createProject({}, sequentialIds('f'))
  useProjectStore.getState().openProject(project)
  useViewStore.getState().setCanvasSize({ width: 1072, height: 700 })
  useViewStore.getState().resetForProject(project)
  tick = 0
  vi.spyOn(playback, 'positionTick').mockImplementation(() => tick)
})
afterEach(() => {
  stop()
  vi.restoreAllMocks()
  useFollowStore.setState({ on: true })
  useProjectStore.getState().closeProject()
})

describe('following the playhead', () => {
  it('moves the drawn view without touching the store, which gets the place on stopping', () => {
    const updates = vi.fn()
    const off = useViewStore.subscribe(updates)
    start()
    for (tick = 100; tick <= 1000; tick += 100) expect(liveView().scrollTick).toBe(tick)
    expect(updates).not.toHaveBeenCalled()
    tick = 1050
    stop()
    expect(stored()).toBe(1050)
    expect(updates).toHaveBeenCalledTimes(1)
    off()
  })

  it('shows the stored view while nothing plays', () => {
    tick = 5000
    expect(liveView().scrollTick).toBe(0)
  })

  it('scrolling by hand stops it until the next play', () => {
    start()
    tick = 2000
    liveView()
    stopFollowing()
    useViewStore.getState().scrollTime(100)
    expect(stored()).toBe(3000)
    tick = 4000
    expect(liveView().scrollTick).toBe(3000)
    stop()
    expect(stored()).toBe(3000)
    start()
    expect(liveView().scrollTick).toBe(4000)
  })

  it('keeps following after a zoom or a switch of view', () => {
    start()
    tick = 2000
    liveView()
    settleView()
    useViewStore.getState().setOrientation('roll')
    expect(stored()).toBe(2000)
    tick = 30000
    expect(liveView()).toMatchObject({ orientation: 'roll', scrollTick: 29000 })
    // The page stays put until the playhead nears its edge again.
    tick = 31000
    expect(liveView().scrollTick).toBe(29000)
  })

  it('can be turned off and on while playing', () => {
    start()
    tick = 2000
    liveView()
    useFollowStore.getState().toggle()
    tick = 3000
    expect(liveView().scrollTick).toBe(2000)
    useFollowStore.getState().toggle()
    expect(liveView().scrollTick).toBe(3000)
  })
})
