// The one shortcut table (UI_SPEC §10). Menus (main), the renderer's key handler and
// the Shortcuts drawer all read from it.
import type { AppPlatform } from './ipc'

export type Platform = AppPlatform

export const COMMAND_IDS = [
  'file.new',
  'file.open',
  'file.import',
  'file.export',
  'file.save',
  'file.saveAs',
  'file.close',
  'app.settings',
  'edit.undo',
  'edit.redo',
  'edit.cut',
  'edit.copy',
  'edit.paste',
  'edit.duplicate',
  'edit.delete',
  'edit.selectAll',
  'edit.deselect',
  'edit.addChange',
  'edit.nudge',
  'edit.nudgeFar',
  'hand.active.left',
  'hand.active.right',
  'hand.active.flip',
  'hand.set.left',
  'hand.set.right',
  'hand.set.flip',
  'hand.set.unassigned',
  'notes.split',
  'length.64th',
  'length.32nd',
  'length.16th',
  'length.eighth',
  'length.quarter',
  'length.half',
  'length.whole',
  'length.triplet',
  'grid.64th',
  'grid.32nd',
  'grid.16th',
  'grid.eighth',
  'grid.quarter',
  'grid.half',
  'grid.whole',
  'grid.triplet',
  'grid.snap',
  'view.falling',
  'view.roll',
  'view.switch',
  'view.zoomIn',
  'view.zoomOut',
  'view.followPlayhead',
  'view.project',
  'view.look',
  'view.showcase',
  'view.showcaseFromPlayhead',
  'view.fullScreen',
  'playback.toggle',
  'playback.toStart',
  'playback.goTo',
  'playback.audition',
  'help.shortcuts',
  'help.credits',
  'help.about',
] as const

export type CommandId = (typeof COMMAND_IDS)[number]

type OnlyOn = { platforms?: readonly Platform[] }

/**
 * - `position`: matched on `KeyboardEvent.code`, handled by the renderer. `mod` is Ctrl,
 *   or Cmd on macOS.
 * - `key`: a named key with no modifiers (`event.key`, `' '` read as `'Space'`),
 *   handled by the renderer.
 * - `letter`: a registered menu accelerator. `mod` is Ctrl, or Cmd on macOS;
 *   `macCtrl` is the literal Control key on macOS.
 */
export type Binding = (
  | { kind: 'position'; code: string; shift?: true; mod?: true }
  | { kind: 'key'; key: string }
  | { kind: 'letter'; key: string; mod?: true; shift?: true; macCtrl?: true }
) &
  OnlyOn

export type ShortcutGroup =
  'Hands' | 'Note length' | 'Grid' | 'Editing' | 'Playback' | 'View' | 'File'

export interface ShortcutEntry {
  id: CommandId
  group: ShortcutGroup
  /** The Shortcuts drawer wording. */
  label: string
  bindings: readonly Binding[]
}

const pos = (code: string, options: { shift?: true; mod?: true } = {}): Binding => ({
  kind: 'position',
  code,
  ...options,
})
const named = (...keys: string[]): Binding[] => keys.map((key) => ({ kind: 'key', key }))
const mod = (key: string, extra: { shift?: true; platforms?: Platform[] } = {}): Binding => ({
  kind: 'letter',
  key,
  mod: true,
  ...extra,
})
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
const NOT_MAC: Platform[] = ['win32', 'linux']

export const SHORTCUTS: readonly ShortcutEntry[] = [
  { id: 'hand.active.left', group: 'Hands', label: 'Active hand: left', bindings: [pos('KeyE')] },
  { id: 'hand.active.right', group: 'Hands', label: 'Active hand: right', bindings: [pos('KeyR')] },
  { id: 'hand.active.flip', group: 'Hands', label: 'Active hand: flip', bindings: [pos('KeyT')] },
  {
    id: 'hand.set.left',
    group: 'Hands',
    label: 'Set hand: left',
    bindings: [pos('KeyE', { shift: true })],
  },
  {
    id: 'hand.set.right',
    group: 'Hands',
    label: 'Set hand: right',
    bindings: [pos('KeyR', { shift: true })],
  },
  {
    id: 'hand.set.flip',
    group: 'Hands',
    label: 'Set hand: flip',
    bindings: [pos('KeyT', { shift: true })],
  },
  {
    id: 'hand.set.unassigned',
    group: 'Hands',
    label: 'Set hand: unassigned',
    bindings: [pos('KeyY', { shift: true })],
  },
  { id: 'notes.split', group: 'Hands', label: 'Split by pitch', bindings: [] },

  // The digits are MuseScore's duration keys, so step entry can reuse them (UI_SPEC §10.1).
  {
    id: 'length.64th',
    group: 'Note length',
    label: 'Note length: 64th',
    bindings: [pos('Digit1')],
  },
  {
    id: 'length.32nd',
    group: 'Note length',
    label: 'Note length: 32nd',
    bindings: [pos('Digit2')],
  },
  {
    id: 'length.16th',
    group: 'Note length',
    label: 'Note length: sixteenth',
    bindings: [pos('Digit3')],
  },
  {
    id: 'length.eighth',
    group: 'Note length',
    label: 'Note length: eighth',
    bindings: [pos('Digit4')],
  },
  {
    id: 'length.quarter',
    group: 'Note length',
    label: 'Note length: quarter',
    bindings: [pos('Digit5')],
  },
  {
    id: 'length.half',
    group: 'Note length',
    label: 'Note length: half',
    bindings: [pos('Digit6')],
  },
  {
    id: 'length.whole',
    group: 'Note length',
    label: 'Note length: whole',
    bindings: [pos('Digit7')],
  },
  // Position-based per UI_SPEC §10.2: Ctrl/Cmd + the physical 3 key, beside the digits.
  {
    id: 'length.triplet',
    group: 'Note length',
    label: 'Note length: triplet',
    bindings: [pos('Digit3', { mod: true })],
  },

  // The grid takes the same keys with Shift.
  {
    id: 'grid.64th',
    group: 'Grid',
    label: 'Grid: 64th',
    bindings: [pos('Digit1', { shift: true })],
  },
  {
    id: 'grid.32nd',
    group: 'Grid',
    label: 'Grid: 32nd',
    bindings: [pos('Digit2', { shift: true })],
  },
  {
    id: 'grid.16th',
    group: 'Grid',
    label: 'Grid: sixteenth',
    bindings: [pos('Digit3', { shift: true })],
  },
  {
    id: 'grid.eighth',
    group: 'Grid',
    label: 'Grid: eighth',
    bindings: [pos('Digit4', { shift: true })],
  },
  {
    id: 'grid.quarter',
    group: 'Grid',
    label: 'Grid: quarter',
    bindings: [pos('Digit5', { shift: true })],
  },
  {
    id: 'grid.half',
    group: 'Grid',
    label: 'Grid: half',
    bindings: [pos('Digit6', { shift: true })],
  },
  {
    id: 'grid.whole',
    group: 'Grid',
    label: 'Grid: whole',
    bindings: [pos('Digit7', { shift: true })],
  },
  {
    id: 'grid.triplet',
    group: 'Grid',
    label: 'Grid: triplet',
    bindings: [pos('Digit3', { mod: true, shift: true })],
  },
  { id: 'grid.snap', group: 'Grid', label: 'Snap to grid', bindings: [pos('KeyG')] },

  { id: 'edit.undo', group: 'Editing', label: 'Undo', bindings: [mod('Z')] },
  {
    id: 'edit.redo',
    group: 'Editing',
    label: 'Redo',
    bindings: [mod('Z', { shift: true }), mod('Y', { platforms: NOT_MAC })],
  },
  { id: 'edit.cut', group: 'Editing', label: 'Cut', bindings: [mod('X')] },
  { id: 'edit.copy', group: 'Editing', label: 'Copy', bindings: [mod('C')] },
  { id: 'edit.paste', group: 'Editing', label: 'Paste', bindings: [mod('V')] },
  { id: 'edit.duplicate', group: 'Editing', label: 'Duplicate', bindings: [mod('D')] },
  { id: 'edit.delete', group: 'Editing', label: 'Delete', bindings: named('Delete', 'Backspace') },
  { id: 'edit.selectAll', group: 'Editing', label: 'Select all', bindings: [mod('A')] },
  { id: 'edit.deselect', group: 'Editing', label: 'Deselect', bindings: named('Escape') },
  { id: 'edit.addChange', group: 'Editing', label: 'Add tempo / meter / key change', bindings: [] },
  { id: 'edit.nudge', group: 'Editing', label: 'Move selection', bindings: named(...ARROWS) },
  {
    id: 'edit.nudgeFar',
    group: 'Editing',
    label: 'Move by an octave or measure',
    bindings: ARROWS.map((a) => mod(a)),
  },

  { id: 'playback.toggle', group: 'Playback', label: 'Play/pause', bindings: named('Space') },
  { id: 'playback.toStart', group: 'Playback', label: 'Back to start', bindings: named('Home') },
  { id: 'playback.goTo', group: 'Playback', label: 'Go to measure', bindings: [mod('G')] },
  { id: 'playback.audition', group: 'Playback', label: 'Preview note audio', bindings: [] },

  { id: 'view.falling', group: 'View', label: 'Falling notes', bindings: [] },
  { id: 'view.roll', group: 'View', label: 'Piano roll', bindings: [] },
  { id: 'view.switch', group: 'View', label: 'Switch view', bindings: [mod('F', { shift: true })] },
  { id: 'view.zoomIn', group: 'View', label: 'Zoom in', bindings: [mod('=')] },
  { id: 'view.zoomOut', group: 'View', label: 'Zoom out', bindings: [mod('-')] },
  { id: 'view.followPlayhead', group: 'View', label: 'Follow playhead', bindings: [] },
  { id: 'view.project', group: 'View', label: 'Project', bindings: [] },
  { id: 'view.look', group: 'View', label: 'Look', bindings: [] },
  {
    id: 'view.showcase',
    group: 'View',
    label: 'Showcase from beginning',
    bindings: [{ kind: 'letter', key: 'F5' }],
  },
  {
    id: 'view.showcaseFromPlayhead',
    group: 'View',
    label: 'Showcase from current location',
    bindings: [{ kind: 'letter', key: 'F5', shift: true }],
  },
  {
    id: 'view.fullScreen',
    group: 'View',
    label: 'Full screen',
    bindings: [
      { kind: 'letter', key: 'F11', platforms: NOT_MAC },
      { kind: 'letter', key: 'F', mod: true, macCtrl: true, platforms: ['darwin'] },
    ],
  },
  { id: 'help.shortcuts', group: 'View', label: 'Keyboard shortcuts', bindings: [mod('/')] },

  { id: 'file.new', group: 'File', label: 'New', bindings: [mod('N')] },
  { id: 'file.open', group: 'File', label: 'Open', bindings: [mod('O')] },
  { id: 'file.import', group: 'File', label: 'Import MIDI', bindings: [mod('I')] },
  { id: 'file.export', group: 'File', label: 'Export MIDI', bindings: [mod('E')] },
  { id: 'file.save', group: 'File', label: 'Save', bindings: [mod('S')] },
  { id: 'file.saveAs', group: 'File', label: 'Save as', bindings: [mod('S', { shift: true })] },
  { id: 'file.close', group: 'File', label: 'Close arrangement', bindings: [mod('W')] },
  { id: 'app.settings', group: 'File', label: 'Settings', bindings: [mod(',')] },
  { id: 'help.credits', group: 'File', label: 'Credits & licenses', bindings: [] },
  { id: 'help.about', group: 'File', label: 'About', bindings: [] },
]

const byId = new Map(SHORTCUTS.map((e) => [e.id, e]))

/** The bindings in force on a platform, without the `platforms` tag. */
export const bindingsFor = (id: CommandId, platform: Platform): Binding[] =>
  (byId.get(id)?.bindings ?? [])
    .filter((b) => !b.platforms || b.platforms.includes(platform))
    .map((b) => {
      const copy = { ...b }
      delete copy.platforms
      return copy
    })

export const isRendererHandled = (b: Binding): boolean => b.kind === 'position' || b.kind === 'key'

export const US_LABELS: Readonly<Record<string, string>> = {
  KeyE: 'E',
  KeyR: 'R',
  KeyT: 'T',
  KeyY: 'Y',
  KeyG: 'G',
  Digit1: '1',
  Digit2: '2',
  Digit3: '3',
  Digit4: '4',
  Digit5: '5',
  Digit6: '6',
  Digit7: '7',
}

export const isCommandId = (value: unknown): value is CommandId =>
  typeof value === 'string' && (COMMAND_IDS as readonly string[]).includes(value)
