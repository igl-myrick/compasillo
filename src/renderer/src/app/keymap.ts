// Matching keydown events against the shortcut table, and labeling bindings with the
// user's own keyboard (UI_SPEC §10.2).
import {
  SHORTCUTS,
  US_LABELS,
  bindingsFor,
  isRendererHandled,
  type Binding,
  type CommandId,
  type Platform,
} from '@shared/shortcuts'

export interface KeyLike {
  code: string
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

export type KeyLabels = Readonly<Record<string, string>>

const ARROW_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

const namedKey = (e: KeyLike): string => (e.key === ' ' ? 'Space' : e.key)

/**
 * The command a renderer-handled key runs, or null. Keys held with Ctrl, Cmd or Alt
 * belong to the menus, except the far nudge (no menu item) and position bindings
 * that carry the platform modifier (Triplet).
 */
export const matchRendererKey = (e: KeyLike, platform: Platform): CommandId | null => {
  if (e.altKey) return null
  const mod = platform === 'darwin' ? e.metaKey : e.ctrlKey
  const other = platform === 'darwin' ? e.ctrlKey : e.metaKey
  if (other) return null
  if (mod && !e.shiftKey && ARROW_KEYS.has(e.key)) return 'edit.nudgeFar'
  for (const entry of SHORTCUTS) {
    for (const b of bindingsFor(entry.id, platform)) {
      if (!isRendererHandled(b)) continue
      if (
        b.kind === 'position' &&
        b.code === e.code &&
        (b.shift ?? false) === e.shiftKey &&
        (b.mod ?? false) === mod
      ) {
        return entry.id
      }
      if (b.kind === 'key' && !mod && !e.shiftKey && b.key === namedKey(e)) return entry.id
    }
  }
  return null
}

/**
 * The letter a key stands for: what it types when that is a Latin letter, else the
 * letter printed on the same physical key (a Cyrillic layout types 'я' on the Z key).
 */
const physicalLetter = (e: KeyLike): string => {
  if (/^[a-zA-Z]$/.test(e.key)) return e.key.toUpperCase()
  const m = /^Key([A-Z])$/.exec(e.code)
  return m?.[1] ?? ''
}

const EDIT_COMMANDS: readonly CommandId[] = [
  'edit.undo',
  'edit.redo',
  'edit.selectAll',
  'edit.cut',
  'edit.copy',
  'edit.paste',
  'edit.duplicate',
]

/**
 * The editing command a Ctrl chord runs (undo, redo, select all, clipboard, duplicate) outside a text field (not on macOS, whose menu
 * claims the key first). The page would otherwise take Ctrl+A for its own text
 * selection before the menu accelerator ever fires.
 */
export const matchEditKey = (e: KeyLike, platform: Platform): CommandId | null => {
  if (platform === 'darwin' || e.altKey || e.metaKey || !e.ctrlKey) return null
  for (const id of EDIT_COMMANDS) {
    for (const b of bindingsFor(id, platform)) {
      if (b.kind === 'letter' && b.mod && (b.shift ?? false) === e.shiftKey) {
        if (b.key === physicalLetter(e)) return id
      }
    }
  }
  return null
}

/** Text fields keep every key except Escape. */
export const shouldHandleKey = (e: KeyLike, targetIsEditable: boolean): boolean =>
  !targetIsEditable || e.key === 'Escape'

export const labelForCode = (code: string, labels: KeyLabels): string => {
  const own = labels[code]
  return own ? own.toUpperCase() : (US_LABELS[code] ?? code)
}

const KEY_NAMES: Readonly<Record<string, string>> = {
  Escape: 'Esc',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
}

const keyName = (key: string): string => KEY_NAMES[key] ?? key

export const formatBinding = (b: Binding, platform: Platform, labels: KeyLabels): string => {
  const mac = platform === 'darwin'
  if (b.kind === 'key') return keyName(b.key)
  if (b.kind === 'position') {
    const label = labelForCode(b.code, labels)
    if (mac) return `${b.shift ? '⇧' : ''}${b.mod ? '⌘' : ''}${label}`
    return [b.mod ? 'Ctrl' : null, b.shift ? 'Shift' : null, label]
      .filter((p): p is string => p !== null)
      .join('+')
  }
  if (mac) {
    // macOS order: ⌃ ⌥ ⇧ ⌘
    return `${b.macCtrl ? '⌃' : ''}${b.shift ? '⇧' : ''}${b.mod ? '⌘' : ''}${keyName(b.key)}`
  }
  return [b.mod ? 'Ctrl' : null, b.shift ? 'Shift' : null, keyName(b.key)]
    .filter((p): p is string => p !== null)
    .join('+')
}

type LayoutMapNavigator = {
  keyboard?: {
    getLayoutMap(): Promise<{ forEach(cb: (value: string, key: string) => void): void }>
  }
}

/** The keyboard-layout map, or {} where Chromium doesn't offer it. */
export const readKeyLabels = async (): Promise<KeyLabels> => {
  try {
    const keyboard = (navigator as LayoutMapNavigator).keyboard
    if (!keyboard) return {}
    const map = await keyboard.getLayoutMap()
    const labels: Record<string, string> = {}
    map.forEach((value, code) => {
      labels[code] = value
    })
    return labels
  } catch {
    return {}
  }
}
