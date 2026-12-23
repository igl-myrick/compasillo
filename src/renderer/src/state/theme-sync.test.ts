import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import { COLOR_TOKENS, deriveBlackKeyShade } from '../render/tokens'
import { useProjectStore } from './project-store'
import { useThemeStore } from './theme-store'
import { startThemeSync } from './theme-sync'

const colors = () => useThemeStore.getState().theme.colors

describe('theme sync', () => {
  const css = new Map<string, string>()
  let stop: () => void

  beforeEach(() => {
    css.clear()
    stop = startThemeSync({ setProperty: (name, value) => css.set(name, value) })
  })
  afterEach(() => {
    stop()
    useThemeStore.getState().setPreview(null)
    useProjectStore.getState().closeProject()
  })

  const openWithLeft = (): void => {
    const p = createProject({}, sequentialIds('t'))
    const track = p.tracks[0]
    if (track) track.handColors = { left: '#ff0000' }
    useProjectStore.getState().openProject(p)
  }

  it('starts from the defaults and follows the open project', () => {
    expect(colors()['hand.left']).toBe(COLOR_TOKENS['hand.left'])
    openWithLeft()
    expect(colors()['hand.left']).toBe('#ff0000')
    expect(colors()['hand.left.black']).toBe(deriveBlackKeyShade('#ff0000'))
    expect(css.get('--hand-left')).toBe('#ff0000')
    useProjectStore.getState().closeProject()
    expect(colors()['hand.left']).toBe(COLOR_TOKENS['hand.left'])
  })

  it('shows a preview without touching the project or its history', () => {
    openWithLeft()
    const { project, history } = useProjectStore.getState()
    useThemeStore.getState().setPreview({ hand: 'right', color: '#00ff00' })
    expect(colors()['hand.right']).toBe('#00ff00')
    expect(colors()['hand.left']).toBe('#ff0000')
    expect(useProjectStore.getState().project).toBe(project)
    expect(useProjectStore.getState().history).toBe(history)
    useThemeStore.getState().setPreview(null)
    expect(colors()['hand.right']).toBe(COLOR_TOKENS['hand.right'])
  })

  it('leaves the theme alone when an edit changes no color', () => {
    openWithLeft()
    const before = useThemeStore.getState().theme
    const { project, history } = useProjectStore.getState()
    if (project) useProjectStore.getState().commit({ ...project, title: 'Other' }, history)
    expect(useThemeStore.getState().theme).toBe(before)
  })
})
