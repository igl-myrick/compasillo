import type { MenuItemConstructorOptions } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import type { CommandId, Platform } from '@shared/shortcuts'
import { menuStateSchema } from '@shared/ipc-schemas'
import { WINDOWLESS_COMMANDS, acceleratorFor, buildMenuTemplate } from './menu'

type Item = MenuItemConstructorOptions

const build = (
  platform: Platform,
  enabled: CommandId[] = [],
  dispatch: (id: CommandId) => void = () => undefined,
  checked: CommandId[] = [],
): Item[] =>
  buildMenuTemplate({
    platform,
    appName: 'Test',
    state: { enabled, checked },
    labels: {},
    dispatch,
    recent: [],
    openRecent: () => undefined,
  })

const children = (item: Item | undefined): Item[] =>
  Array.isArray(item?.submenu) ? item.submenu : []

const all = (items: Item[]): Item[] => items.flatMap((i) => [i, ...all(children(i))])

const find = (items: Item[], id: string): Item => {
  const item = all(items).find((i) => i.id === id)
  if (!item) throw new Error(`no item ${id}`)
  return item
}

const menuNamed = (items: Item[], label: string): Item[] =>
  children(items.find((i) => i.label === label))

const openRecentMenu = (items: Item[]): Item => {
  const item = menuNamed(items, 'File').find((i) => i.label === 'Open Recent')
  if (!item) throw new Error('no Open Recent')
  return item
}

it('Import MIDI… works on macOS with no window open', () => {
  const item = find(build('darwin', [...WINDOWLESS_COMMANDS]), 'file.import')
  expect(item.enabled).toBe(true)
})

it.each(['help.about', 'help.credits'] as const)('%s works on macOS with no window', (id) => {
  expect(find(build('darwin', [...WINDOWLESS_COMMANDS]), id).enabled).toBe(true)
})

describe('View › Full Screen', () => {
  it.each(['win32', 'linux', 'darwin'] as const)('works on %s with no page state', (platform) => {
    // Electron's role does the work, so no page command has to turn it on.
    const item = find(build(platform), 'view.fullScreen')
    expect(item).toMatchObject({ role: 'togglefullscreen', enabled: true })
  })
})

describe('File › Open Recent', () => {
  const recent = [
    { path: '/music/one.cmps', title: 'One' },
    { path: '/music/two.cmps', title: 'Two' },
  ]
  const buildWith = (entries: typeof recent, openRecent: (path: string) => void) =>
    buildMenuTemplate({
      platform: 'win32',
      appName: 'Test',
      state: { enabled: [], checked: [] },
      labels: {},
      dispatch: () => undefined,
      recent: entries,
      openRecent,
    })

  it('lists the recent files by title and opens the clicked one', () => {
    const openRecent = vi.fn()
    const menu = openRecentMenu(buildWith(recent, openRecent))
    expect(menu.enabled).toBe(true)
    const items = children(menu)
    expect(items.map((i) => i.label)).toEqual(['One', 'Two'])
    ;(items[1]?.click as () => void)()
    expect(openRecent).toHaveBeenCalledWith('/music/two.cmps')
  })

  it('is disabled with no recent files', () => {
    const menu = openRecentMenu(buildWith([], vi.fn()))
    expect(menu.enabled).toBe(false)
  })

  it('an ampersand in a title is shown, not taken as a mnemonic', () => {
    const menu = openRecentMenu(buildWith([{ path: '/a.cmps', title: 'Salt & Pepper' }], vi.fn()))
    expect(children(menu)[0]?.label).toBe('Salt && Pepper')
  })

  it('keeps the title as is on macOS, which has no mnemonics', () => {
    const t = buildMenuTemplate({
      platform: 'darwin',
      appName: 'Test',
      state: { enabled: [], checked: [] },
      labels: {},
      dispatch: () => undefined,
      recent: [{ path: '/a.cmps', title: 'Salt & Pepper' }],
      openRecent: vi.fn(),
    })
    expect(children(openRecentMenu(t))[0]?.label).toBe('Salt & Pepper')
  })
})

describe('buildMenuTemplate', () => {
  it('has the macOS app menu, and no Settings in File', () => {
    const t = build('darwin')
    expect(t[0]?.label).toBe('Test')
    const app = children(t[0])
    expect(app.map((i) => i.id).filter(Boolean)).toEqual(['help.about', 'app.settings'])
    expect(app.map((i) => i.role).filter(Boolean)).toEqual(['hide', 'quit'])
    expect(menuNamed(t, 'File').some((i) => i.id === 'app.settings')).toBe(false)
    expect(menuNamed(t, 'Help').some((i) => i.id === 'help.about')).toBe(false)
    expect(t.some((i) => i.role === 'windowMenu')).toBe(true)
  })

  it('ends File with Settings and Exit on Windows, with About in Help', () => {
    const t = build('win32')
    const file = menuNamed(t, 'File')
    expect(file.at(-1)?.role).toBe('quit')
    expect(file.some((i) => i.id === 'app.settings')).toBe(true)
    expect(menuNamed(t, 'Help').some((i) => i.id === 'help.about')).toBe(true)
    expect(t.some((i) => i.role === 'windowMenu')).toBe(false)
  })

  it('enables only the listed commands, plus the text commands', () => {
    const t = build('win32', ['file.new'])
    expect(find(t, 'file.new').enabled).toBe(true)
    expect(find(t, 'file.close').enabled).toBe(false)
    expect(find(t, 'view.zoomIn').enabled).toBe(false)
    expect(find(t, 'edit.copy').enabled).toBe(true)
  })

  it('checks the listed commands', () => {
    const t = build('win32', [], undefined, ['view.roll'])
    expect(find(t, 'view.roll').checked).toBe(true)
    expect(find(t, 'view.falling').checked).toBe(false)
  })

  it('shows renderer-handled keys without registering them', () => {
    const t = build('win32')
    expect(find(t, 'hand.active.left')).toMatchObject({
      accelerator: 'E',
      registerAccelerator: false,
    })
    expect(find(t, 'playback.toggle')).toMatchObject({
      accelerator: 'Space',
      registerAccelerator: false,
    })
    expect(find(t, 'length.triplet')).toMatchObject({
      accelerator: 'CmdOrCtrl+3',
      registerAccelerator: false,
    })
    expect(find(t, 'grid.triplet')).toMatchObject({
      accelerator: 'CmdOrCtrl+Shift+3',
      registerAccelerator: false,
    })
    expect(find(t, 'length.quarter').accelerator).toBe('5')
    expect(find(t, 'grid.quarter').accelerator).toBe('Shift+5')
    const undo = find(t, 'edit.undo')
    expect(undo.accelerator).toBe('CmdOrCtrl+Z')
    expect(undo.registerAccelerator).not.toBe(false)
  })

  it('dispatches the command on click', () => {
    const dispatch = vi.fn()
    const item = find(build('linux', ['view.zoomIn'], dispatch), 'view.zoomIn')
    ;(item.click as () => void)()
    expect(dispatch).toHaveBeenCalledWith('view.zoomIn')
  })

  it('ignores a renderer-handled key that fires as a menu key equivalent', () => {
    // macOS may honour E, Space or Backspace as key equivalents despite
    // registerAccelerator: false; those keys belong to the renderer, which skips
    // them while a text field has focus.
    const dispatch = vi.fn()
    const click = (id: string, triggeredByAccelerator: boolean): void => {
      const item = find(build('darwin', ['hand.active.left', 'view.zoomIn'], dispatch), id)
      ;(item.click as (m: unknown, w: unknown, e: { triggeredByAccelerator: boolean }) => void)(
        null,
        null,
        { triggeredByAccelerator },
      )
    }
    click('hand.active.left', true)
    expect(dispatch).not.toHaveBeenCalled()
    click('hand.active.left', false)
    click('view.zoomIn', true)
    expect(dispatch.mock.calls).toEqual([['hand.active.left'], ['view.zoomIn']])
  })

  it('has no menu item for the arrow keys', () => {
    const ids = all(build('win32')).map((i) => i.id)
    expect(ids).not.toContain('edit.nudge')
    expect(ids).not.toContain('edit.nudgeFar')
  })
})

describe('acceleratorFor', () => {
  it("uses the layout's character when Electron accepts it, else the US label", () => {
    expect(acceleratorFor({ kind: 'position', code: 'Digit2' }, 'win32', { Digit2: 'é' })).toBe('2')
    expect(acceleratorFor({ kind: 'position', code: 'Digit1' }, 'win32', { Digit1: '&' })).toBe('&')
    expect(
      acceleratorFor({ kind: 'position', code: 'KeyY', shift: true }, 'linux', { KeyY: 'z' }),
    ).toBe('Shift+Z')
  })

  it('maps full screen per platform', () => {
    expect(
      acceleratorFor({ kind: 'letter', key: 'F', mod: true, macCtrl: true }, 'darwin', {}),
    ).toBe('Ctrl+Cmd+F')
    expect(acceleratorFor({ kind: 'letter', key: 'F11' }, 'linux', {})).toBe('F11')
  })
})

describe('menu state schema', () => {
  it('rejects unknown command ids', () => {
    expect(menuStateSchema.safeParse({ enabled: ['nope'], checked: [] }).success).toBe(false)
    expect(menuStateSchema.safeParse({ enabled: ['file.new'], checked: [] }).success).toBe(true)
  })
})

describe('View › Showcase', () => {
  it('starts from the beginning or from the current location', () => {
    const showcase = menuNamed(build('win32', ['view.showcase']), 'View').find(
      (i) => i.label === 'Showcase',
    )
    expect(children(showcase)).toMatchObject([
      { id: 'view.showcase', label: 'Start from Beginning', accelerator: 'F5', enabled: true },
      {
        id: 'view.showcaseFromPlayhead',
        label: 'Start from Current Location',
        accelerator: 'Shift+F5',
        enabled: false,
      },
    ])
  })
})
