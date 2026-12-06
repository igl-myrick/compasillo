// The Shortcuts drawer's rows, built from the one shortcut table (@shared/shortcuts).
import { SHORTCUTS, bindingsFor, type Platform, type ShortcutGroup } from '@shared/shortcuts'
import { formatBinding, type KeyLabels } from '../../app/keymap'

const GROUP_ORDER: readonly ShortcutGroup[] = [
  'Hands',
  'Note length',
  'Grid',
  'Editing',
  'Playback',
  'View',
  'File',
]

export type ShortcutRow = { label: string; keys: string[] }

/** Only commands with a binding on this platform are listed. */
export const groupShortcuts = (
  platform: Platform,
  labels: KeyLabels,
): Array<{ group: ShortcutGroup; rows: ShortcutRow[] }> =>
  GROUP_ORDER.map((group) => ({
    group,
    rows: SHORTCUTS.filter((e) => e.group === group)
      .map((e) => ({
        label: e.label,
        keys: bindingsFor(e.id, platform).map((b) => formatBinding(b, platform, labels)),
      }))
      .filter((row) => row.keys.length > 0),
  })).filter((g) => g.rows.length > 0)
