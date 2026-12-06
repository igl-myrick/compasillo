import { describe, expect, it } from 'vitest'
import { SHORTCUTS, bindingsFor, isRendererHandled, type Binding, type Platform } from './shortcuts'

const PLATFORMS: Platform[] = ['darwin', 'win32', 'linux']

const keyOf = (b: Binding): string =>
  b.kind === 'position'
    ? `position:${b.code}:${String(b.shift ?? false)}:${String(b.mod ?? false)}`
    : b.kind === 'key'
      ? `key:${b.key}`
      : `letter:${b.key}:${String(b.mod ?? false)}:${String(b.shift ?? false)}:${String(b.macCtrl ?? false)}`

describe('SHORTCUTS', () => {
  it('never binds the same keys to two commands', () => {
    for (const platform of PLATFORMS) {
      const seen = new Map<string, string>()
      for (const entry of SHORTCUTS) {
        for (const b of bindingsFor(entry.id, platform)) {
          const k = keyOf(b)
          expect(seen.get(k), `${platform} ${k}`).toBeUndefined()
          seen.set(k, entry.id)
        }
      }
    }
  })

  it('registers no plain letter: every letter binding has a modifier or is an F-key', () => {
    for (const entry of SHORTCUTS) {
      for (const b of entry.bindings) {
        if (b.kind === 'letter') expect(b.mod === true || /^F\d+$/.test(b.key)).toBe(true)
      }
    }
  })

  it('uses exactly the position-based keys of UI_SPEC §10.2', () => {
    const codes = new Set(
      SHORTCUTS.flatMap((e) => e.bindings).flatMap((b) => (b.kind === 'position' ? [b.code] : [])),
    )
    expect([...codes].sort()).toEqual(
      [
        'KeyE',
        'KeyR',
        'KeyT',
        'KeyY',
        'KeyG',
        ...[1, 2, 3, 4, 5, 6, 7].map((n) => `Digit${String(n)}`),
      ].sort(),
    )
  })

  it('has Ctrl+Y for redo only off macOS', () => {
    expect(bindingsFor('edit.redo', 'darwin')).toHaveLength(1)
    expect(bindingsFor('edit.redo', 'win32')).toHaveLength(2)
  })

  it('uses Ctrl+Cmd+F for full screen on macOS and F11 elsewhere', () => {
    expect(bindingsFor('view.fullScreen', 'darwin')).toEqual([
      { kind: 'letter', key: 'F', mod: true, macCtrl: true },
    ])
    expect(bindingsFor('view.fullScreen', 'linux')).toEqual([{ kind: 'letter', key: 'F11' }])
  })

  it('treats position and named keys as renderer-handled', () => {
    expect(isRendererHandled({ kind: 'position', code: 'KeyE' })).toBe(true)
    expect(isRendererHandled({ kind: 'key', key: 'Space' })).toBe(true)
    expect(isRendererHandled({ kind: 'letter', key: 'Z', mod: true })).toBe(false)
  })
})
