import { describe, expect, it } from 'vitest'
import {
  formatBinding,
  labelForCode,
  matchEditKey,
  matchRendererKey,
  shouldHandleKey,
  type KeyLike,
} from './keymap'

const key = (over: Partial<KeyLike>): KeyLike => ({
  code: '',
  key: '',
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...over,
})

describe('matchRendererKey', () => {
  it('matches hand keys by position', () => {
    expect(matchRendererKey(key({ code: 'KeyE', key: 'e' }), 'win32')).toBe('hand.active.left')
    expect(matchRendererKey(key({ code: 'KeyE', key: 'E', shiftKey: true }), 'win32')).toBe(
      'hand.set.left',
    )
  })

  it('matches grid digits by position on AZERTY', () => {
    expect(matchRendererKey(key({ code: 'Digit1', key: '&' }), 'linux')).toBe('length.64th')
    expect(matchRendererKey(key({ code: 'Digit7', key: 'è' }), 'linux')).toBe('length.whole')
  })

  it('ignores keys held with Ctrl, Cmd or Alt', () => {
    expect(matchRendererKey(key({ code: 'KeyE', key: 'e', ctrlKey: true }), 'win32')).toBeNull()
    expect(matchRendererKey(key({ code: 'KeyE', key: 'e', altKey: true }), 'win32')).toBeNull()
    expect(matchRendererKey(key({ code: 'KeyE', key: 'e', metaKey: true }), 'darwin')).toBeNull()
  })

  it('matches named keys', () => {
    expect(matchRendererKey(key({ code: 'Space', key: ' ' }), 'win32')).toBe('playback.toggle')
    expect(matchRendererKey(key({ code: 'Backspace', key: 'Backspace' }), 'win32')).toBe(
      'edit.delete',
    )
    expect(matchRendererKey(key({ code: 'Escape', key: 'Escape' }), 'darwin')).toBe('edit.deselect')
    expect(matchRendererKey(key({ code: 'ArrowLeft', key: 'ArrowLeft' }), 'darwin')).toBe(
      'edit.nudge',
    )
  })

  it('matches a numpad Delete by key, whatever its code', () => {
    expect(matchRendererKey(key({ code: 'NumpadDecimal', key: 'Delete' }), 'win32')).toBe(
      'edit.delete',
    )
  })

  it('matches the far nudge with the platform modifier', () => {
    const up = { code: 'ArrowUp', key: 'ArrowUp' }
    expect(matchRendererKey(key({ ...up, ctrlKey: true }), 'win32')).toBe('edit.nudgeFar')
    expect(matchRendererKey(key({ ...up, ctrlKey: true }), 'darwin')).toBeNull()
    expect(matchRendererKey(key({ ...up, metaKey: true }), 'darwin')).toBe('edit.nudgeFar')
  })
})

describe('Grid keys (Shift + the physical digit keys)', () => {
  it('match by position, whatever the layout types', () => {
    expect(matchRendererKey(key({ code: 'Digit1', key: '1', shiftKey: true }), 'linux')).toBe(
      'grid.64th',
    )
    expect(matchRendererKey(key({ code: 'Digit5', key: '5', shiftKey: true }), 'win32')).toBe(
      'grid.quarter',
    )
    const azerty3 = { code: 'Digit3', key: '3', shiftKey: true }
    expect(matchRendererKey(key({ ...azerty3, ctrlKey: true }), 'win32')).toBe('grid.triplet')
    expect(matchRendererKey(key({ ...azerty3, metaKey: true }), 'darwin')).toBe('grid.triplet')
  })
})

describe('Triplet (Ctrl/Cmd + the physical 3 key)', () => {
  it('matches by position, whatever the layout types', () => {
    const azerty = { code: 'Digit3', key: '"' }
    expect(matchRendererKey(key({ ...azerty, ctrlKey: true }), 'win32')).toBe('length.triplet')
    expect(matchRendererKey(key({ ...azerty, ctrlKey: true }), 'linux')).toBe('length.triplet')
    expect(matchRendererKey(key({ ...azerty, metaKey: true }), 'darwin')).toBe('length.triplet')
  })

  it('leaves other chords and a plain 3 alone', () => {
    expect(matchRendererKey(key({ code: 'Digit3', key: '3' }), 'win32')).toBe('length.16th')
    expect(matchRendererKey(key({ code: 'Digit3', key: '3', ctrlKey: true }), 'darwin')).toBeNull()
    expect(matchRendererKey(key({ code: 'Digit4', key: '4', ctrlKey: true }), 'win32')).toBeNull()
  })
})

describe('shouldHandleKey', () => {
  it('leaves text fields alone except for Escape', () => {
    expect(shouldHandleKey(key({ code: 'Space', key: ' ' }), true)).toBe(false)
    expect(shouldHandleKey(key({ code: 'Escape', key: 'Escape' }), true)).toBe(true)
    expect(shouldHandleKey(key({ code: 'Space', key: ' ' }), false)).toBe(true)
  })
})

describe('labels', () => {
  it("uses the keyboard's own character, else the US label", () => {
    expect(labelForCode('Digit1', { Digit1: '&' })).toBe('&')
    expect(labelForCode('KeyE', {})).toBe('E')
    expect(labelForCode('KeyY', { KeyY: 'z' })).toBe('Z')
  })

  it('formats per platform', () => {
    const redo = { kind: 'letter', key: 'Z', mod: true, shift: true } as const
    expect(formatBinding(redo, 'win32', {})).toBe('Ctrl+Shift+Z')
    expect(formatBinding(redo, 'darwin', {})).toBe('⇧⌘Z')
    expect(
      formatBinding({ kind: 'letter', key: 'F', mod: true, macCtrl: true }, 'darwin', {}),
    ).toBe('⌃⌘F')
    expect(
      formatBinding({ kind: 'position', code: 'KeyY', shift: true }, 'linux', { KeyY: 'z' }),
    ).toBe('Shift+Z')
    expect(formatBinding({ kind: 'key', key: 'Space' }, 'win32', {})).toBe('Space')
  })
})

describe('matchEditKey', () => {
  it('matches undo, redo and select all on Ctrl', () => {
    const ctrl = (k: string, shiftKey = false) => key({ key: k, ctrlKey: true, shiftKey })
    expect(matchEditKey(ctrl('z'), 'win32')).toBe('edit.undo')
    expect(matchEditKey(ctrl('Z', true), 'linux')).toBe('edit.redo')
    expect(matchEditKey(ctrl('y'), 'win32')).toBe('edit.redo')
    expect(matchEditKey(ctrl('a'), 'win32')).toBe('edit.selectAll')
    expect(matchEditKey(ctrl('x'), 'win32')).toBe('edit.cut')
    expect(matchEditKey(ctrl('c'), 'win32')).toBe('edit.copy')
    expect(matchEditKey(ctrl('v'), 'linux')).toBe('edit.paste')
    expect(matchEditKey(ctrl('d'), 'linux')).toBe('edit.duplicate')
  })

  it('matches by physical key on a non-Latin layout', () => {
    const ctrl = { ctrlKey: true }
    expect(matchEditKey(key({ code: 'KeyZ', key: 'я', ...ctrl }), 'win32')).toBe('edit.undo')
    expect(matchEditKey(key({ code: 'KeyZ', key: 'Я', shiftKey: true, ...ctrl }), 'linux')).toBe(
      'edit.redo',
    )
    expect(matchEditKey(key({ code: 'KeyY', key: 'н', ...ctrl }), 'win32')).toBe('edit.redo')
    expect(matchEditKey(key({ code: 'KeyA', key: 'ф', ...ctrl }), 'win32')).toBe('edit.selectAll')
  })

  it('leaves macOS to its menu and ignores other chords', () => {
    expect(matchEditKey(key({ key: 'z', metaKey: true }), 'darwin')).toBeNull()
    expect(matchEditKey(key({ key: 'z', ctrlKey: true }), 'darwin')).toBeNull()
    expect(matchEditKey(key({ key: 'z' }), 'win32')).toBeNull()
    expect(matchEditKey(key({ key: 'y', ctrlKey: true }), 'darwin')).toBeNull()
    expect(matchEditKey(key({ key: 'q', ctrlKey: true }), 'win32')).toBeNull()
  })
})
