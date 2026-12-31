// Native menus built from the shared shortcut table (UI_SPEC §10.1). Menu clicks go
// back to the renderer as command IDs; main never decides what a command does.
import type { MenuItemConstructorOptions } from 'electron'
import type { MenuState } from '@shared/ipc'
import {
  US_LABELS,
  bindingsFor,
  isRendererHandled,
  type Binding,
  type CommandId,
  type Platform,
} from '@shared/shortcuts'

type Item = MenuItemConstructorOptions

/** Commands a focused text field handles natively; never disabled. */
export const TEXT_COMMANDS: ReadonlySet<CommandId> = new Set<CommandId>([
  'edit.undo',
  'edit.redo',
  'edit.cut',
  'edit.copy',
  'edit.paste',
  'edit.selectAll',
])

/** What works with no window open (macOS): each opens one and runs there. */
export const WINDOWLESS_COMMANDS: readonly CommandId[] = [
  'file.new',
  'file.open',
  'file.import',
  'app.settings',
  'help.credits',
  'help.about',
]

// Characters Electron accepts as an accelerator key, besides A–Z and 0–9.
const ACCELERATOR_PUNCTUATION = new Set(')!@#$%^&*(:;+=<,_->.?/~`{][|\\}"\''.split(''))

const NAMED_ACCELERATORS: Readonly<Record<string, string>> = {
  Space: 'Space',
  Delete: 'Delete',
  Backspace: 'Backspace',
  Escape: 'Escape',
  Home: 'Home',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
}

const acceptsKey = (key: string): boolean =>
  /^[A-Z0-9]$/.test(key) || ACCELERATOR_PUNCTUATION.has(key)

export const acceleratorFor = (
  b: Binding,
  platform: Platform,
  labels: Record<string, string>,
): string => {
  if (b.kind === 'key') return NAMED_ACCELERATORS[b.key] ?? b.key
  if (b.kind === 'position') {
    const own = labels[b.code]?.toUpperCase()
    const key = own && acceptsKey(own) ? own : (US_LABELS[b.code] ?? b.code)
    return [b.mod ? 'CmdOrCtrl' : null, b.shift ? 'Shift' : null, key]
      .filter((part): part is string => part !== null)
      .join('+')
  }
  const parts: string[] = []
  if (b.macCtrl && platform === 'darwin') parts.push('Ctrl', 'Cmd')
  else if (b.mod) parts.push('CmdOrCtrl')
  if (b.shift) parts.push('Shift')
  parts.push(NAMED_ACCELERATORS[b.key] ?? b.key)
  return parts.join('+')
}

export interface MenuInput {
  platform: Platform
  appName: string
  state: MenuState
  labels: Record<string, string>
  dispatch: (id: CommandId) => void
  /** File › Open Recent, newest first. */
  recent: readonly { path: string; title: string }[]
  openRecent: (path: string) => void
}

const SEPARATOR: Item = { type: 'separator' }

export const buildMenuTemplate = (input: MenuInput): Item[] => {
  const { platform, appName, state, labels, dispatch, recent, openRecent } = input
  const enabled = new Set(state.enabled)
  const checked = new Set(state.checked)
  const mac = platform === 'darwin'

  const item = (
    id: CommandId,
    label: string,
    extra: Partial<Pick<Item, 'type' | 'role'>> = {},
  ): Item => {
    const binding = bindingsFor(id, platform)[0]
    const result: Item = {
      id,
      label,
      // An item with a role is Electron's own, so no page command turns it on.
      enabled: extra.role !== undefined || TEXT_COMMANDS.has(id) || enabled.has(id),
      ...extra,
    }
    if (extra.type === 'checkbox' || extra.type === 'radio') result.checked = checked.has(id)
    if (!extra.role) {
      const rendererKey = binding !== undefined && isRendererHandled(binding)
      result.click = (_item, _window, event) => {
        // macOS can fire key equivalents despite registerAccelerator: false. Those
        // keys belong to the renderer, which ignores them while a text field has focus.
        if (rendererKey && event.triggeredByAccelerator) return
        dispatch(id)
      }
    }
    if (binding) {
      result.accelerator = acceleratorFor(binding, platform, labels)
      if (isRendererHandled(binding)) result.registerAccelerator = false
    }
    return result
  }

  const appMenu: Item = {
    label: appName,
    submenu: [
      item('help.about', `About ${appName}`),
      SEPARATOR,
      item('app.settings', 'Settings…'),
      SEPARATOR,
      { role: 'hide' },
      SEPARATOR,
      { role: 'quit' },
    ],
  }

  const file: Item = {
    label: 'File',
    submenu: [
      item('file.new', 'New'),
      item('file.open', 'Open…'),
      {
        label: 'Open Recent',
        enabled: recent.length > 0,
        submenu: recent.map((entry): Item => ({
          // Windows and Linux read a single & as a mnemonic marker.
          label: mac ? entry.title : entry.title.replaceAll('&', '&&'),
          click: () => {
            openRecent(entry.path)
          },
        })),
      },
      item('file.import', 'Import MIDI…'),
      item('file.export', 'Export MIDI…'),
      SEPARATOR,
      item('file.save', 'Save'),
      item('file.saveAs', 'Save As…'),
      SEPARATOR,
      item('file.close', 'Close Arrangement'),
      ...(mac ? [] : [SEPARATOR, item('app.settings', 'Settings…'), SEPARATOR]),
      ...(mac ? [] : [{ role: 'quit', label: 'Exit' } satisfies Item]),
    ],
  }

  const edit: Item = {
    label: 'Edit',
    submenu: [
      item('edit.undo', 'Undo'),
      item('edit.redo', 'Redo'),
      SEPARATOR,
      item('edit.cut', 'Cut'),
      item('edit.copy', 'Copy'),
      item('edit.paste', 'Paste'),
      item('edit.duplicate', 'Duplicate'),
      item('edit.delete', 'Delete'),
      SEPARATOR,
      item('edit.selectAll', 'Select All'),
      item('edit.deselect', 'Deselect'),
      SEPARATOR,
      item('edit.addChange', 'Add Tempo / Meter / Key Change…'),
    ],
  }

  const notes: Item = {
    label: 'Notes',
    submenu: [
      {
        label: 'Active Hand',
        submenu: [
          item('hand.active.left', 'Left'),
          item('hand.active.right', 'Right'),
          item('hand.active.flip', 'Flip'),
        ],
      },
      {
        label: 'Set Hand',
        submenu: [
          item('hand.set.left', 'Left'),
          item('hand.set.right', 'Right'),
          item('hand.set.flip', 'Flip'),
          item('hand.set.unassigned', 'Unassigned'),
        ],
      },
      item('notes.split', 'Split by Pitch…'),
      SEPARATOR,
      {
        label: 'Note Length',
        submenu: [
          item('length.64th', '64th', { type: 'radio' }),
          item('length.32nd', '32nd', { type: 'radio' }),
          item('length.16th', 'Sixteenth', { type: 'radio' }),
          item('length.eighth', 'Eighth', { type: 'radio' }),
          item('length.quarter', 'Quarter', { type: 'radio' }),
          item('length.half', 'Half', { type: 'radio' }),
          item('length.whole', 'Whole', { type: 'radio' }),
          SEPARATOR,
          item('length.triplet', 'Triplet', { type: 'checkbox' }),
        ],
      },
      {
        label: 'Grid',
        submenu: [
          item('grid.64th', '64th', { type: 'radio' }),
          item('grid.32nd', '32nd', { type: 'radio' }),
          item('grid.16th', 'Sixteenth', { type: 'radio' }),
          item('grid.eighth', 'Eighth', { type: 'radio' }),
          item('grid.quarter', 'Quarter', { type: 'radio' }),
          item('grid.half', 'Half', { type: 'radio' }),
          item('grid.whole', 'Whole', { type: 'radio' }),
          SEPARATOR,
          item('grid.triplet', 'Triplet', { type: 'checkbox' }),
        ],
      },
      item('grid.snap', 'Snap to Grid', { type: 'checkbox' }),
    ],
  }

  const view: Item = {
    label: 'View',
    submenu: [
      item('view.falling', 'Falling Notes', { type: 'radio' }),
      item('view.roll', 'Piano Roll', { type: 'radio' }),
      // A separate item: two radio items can't share one accelerator.
      item('view.switch', 'Switch View'),
      SEPARATOR,
      item('view.zoomIn', 'Zoom In'),
      item('view.zoomOut', 'Zoom Out'),
      SEPARATOR,
      item('view.followPlayhead', 'Follow Playhead', { type: 'checkbox' }),
      SEPARATOR,
      item('view.project', 'Project…'),
      item('view.look', 'Look…'),
      SEPARATOR,
      {
        label: 'Showcase',
        submenu: [
          item('view.showcase', 'Start from Beginning'),
          item('view.showcaseFromPlayhead', 'Start from Current Location'),
        ],
      },
      item('view.fullScreen', 'Full Screen', { role: 'togglefullscreen' }),
    ],
  }

  const playback: Item = {
    label: 'Playback',
    submenu: [
      item('playback.toggle', 'Play/Pause'),
      item('playback.toStart', 'Back to Start'),
      item('playback.goTo', 'Go to Measure…'),
      SEPARATOR,
      item('playback.audition', 'Preview Note Audio', { type: 'checkbox' }),
    ],
  }

  const help: Item = {
    label: 'Help',
    submenu: [
      item('help.shortcuts', 'Keyboard Shortcuts'),
      item('help.credits', 'Credits & Licenses'),
      ...(mac ? [] : [SEPARATOR, item('help.about', `About ${appName}`)]),
    ],
  }

  return [
    ...(mac ? [appMenu] : []),
    file,
    edit,
    notes,
    view,
    playback,
    ...(mac ? [{ role: 'windowMenu' } satisfies Item] : []),
    help,
  ]
}
