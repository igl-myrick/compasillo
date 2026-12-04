import { describe, expect, it } from 'vitest'
import { US_LABELS } from '@shared/shortcuts'
import { groupShortcuts } from './shortcut-groups'

const rowsOf = (groups: ReturnType<typeof groupShortcuts>, group: string) =>
  groups.find((g) => g.group === group)?.rows ?? []

describe('groupShortcuts', () => {
  it('lists the groups in drawer order, starting with Hands', () => {
    const groups = groupShortcuts('win32', US_LABELS)
    expect(groups.map((g) => g.group)).toEqual([
      'Hands',
      'Grid',
      'Editing',
      'Playback',
      'View',
      'File',
    ])
    expect(groups[0]?.rows[0]).toEqual({ label: 'Active hand: left', keys: ['E'] })
  })

  it('shows every binding for a command', () => {
    const redo = rowsOf(groupShortcuts('win32', US_LABELS), 'Editing').find(
      (r) => r.label === 'Redo',
    )
    expect(redo?.keys).toEqual(['Ctrl+Shift+Z', 'Ctrl+Y'])
  })

  it('shows only the bindings of the platform', () => {
    const redo = rowsOf(groupShortcuts('darwin', US_LABELS), 'Editing').find(
      (r) => r.label === 'Redo',
    )
    expect(redo?.keys).toEqual(['⇧⌘Z'])
  })

  it('leaves out commands with no binding', () => {
    const labels = groupShortcuts('win32', US_LABELS).flatMap((g) => g.rows.map((r) => r.label))
    expect(labels).not.toContain('Split by pitch')
    expect(labels).not.toContain('Piano roll')
  })
})
