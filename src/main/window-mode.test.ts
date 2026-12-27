import { describe, expect, it } from 'vitest'
import type { AppPlatform } from '@shared/ipc'
import { createWindowMode } from './window-mode'

const setup = (platform: AppPlatform = 'win32') => {
  const menuBar: boolean[] = []
  const blockers = { started: 0, running: new Set<number>() }
  const mode = createWindowMode({
    platform,
    setMenuBarVisible: (on) => {
      menuBar.push(on)
    },
    startBlocker: () => {
      blockers.started++
      blockers.running.add(blockers.started)
      return blockers.started
    },
    stopBlocker: (id) => {
      blockers.running.delete(id)
    },
  })
  return { mode, menuBar, blockers }
}

describe('the menu bar', () => {
  it('hides only while Showcase is open and the window is full screen', () => {
    const { mode, menuBar } = setup()
    mode.fullScreenChanged(true)
    expect(menuBar).toEqual([])
    mode.showcaseChanged({ active: true, playing: false })
    expect(menuBar).toEqual([false])
    mode.showcaseChanged({ active: true, playing: true })
    expect(menuBar).toEqual([false])
    mode.fullScreenChanged(false)
    expect(menuBar).toEqual([false, true])
  })

  it('comes back when Showcase closes in full screen', () => {
    const { mode, menuBar } = setup('linux')
    mode.showcaseChanged({ active: true, playing: false })
    mode.fullScreenChanged(true)
    mode.showcaseChanged({ active: false, playing: false })
    expect(menuBar).toEqual([false, true])
  })

  it('is shown again on leaving full screen even if Showcase closed first', () => {
    // Electron puts back the visibility it saved on entering: hidden.
    const { mode, menuBar } = setup()
    mode.showcaseChanged({ active: true, playing: false })
    mode.fullScreenChanged(true)
    mode.showcaseChanged({ active: false, playing: false })
    mode.fullScreenChanged(false)
    expect(menuBar.at(-1)).toBe(true)
    expect(menuBar.length).toBe(3)
  })

  it('is never touched on macOS, whose menu bar the system hides', () => {
    const { mode, menuBar } = setup('darwin')
    mode.showcaseChanged({ active: true, playing: true })
    mode.fullScreenChanged(true)
    mode.fullScreenChanged(false)
    mode.reset()
    expect(menuBar).toEqual([])
  })
})

describe('keeping the display awake', () => {
  it('starts once while Showcase plays and stops on pause', () => {
    const { mode, blockers } = setup()
    mode.showcaseChanged({ active: true, playing: false })
    expect(blockers.running.size).toBe(0)
    mode.showcaseChanged({ active: true, playing: true })
    mode.showcaseChanged({ active: true, playing: true })
    expect(blockers.started).toBe(1)
    expect(blockers.running.size).toBe(1)
    mode.showcaseChanged({ active: true, playing: false })
    expect(blockers.running.size).toBe(0)
  })

  it('doesn’t start for playback in the Editor', () => {
    const { mode, blockers } = setup()
    mode.showcaseChanged({ active: false, playing: true })
    expect(blockers.started).toBe(0)
  })

  it('stops on leaving and on reset', () => {
    const { mode, blockers } = setup()
    mode.showcaseChanged({ active: true, playing: true })
    mode.showcaseChanged({ active: false, playing: false })
    expect(blockers.running.size).toBe(0)
    mode.showcaseChanged({ active: true, playing: true })
    mode.reset()
    expect(blockers.running.size).toBe(0)
    mode.reset()
    expect(blockers.started).toBe(2)
  })
})
