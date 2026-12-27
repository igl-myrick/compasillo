import { describe, expect, it, vi } from 'vitest'
import { createCommandRegistry, type CommandContext } from './commands'

const setup = (ctx: CommandContext) => {
  let context = ctx
  const registry = createCommandRegistry(() => context)
  return {
    registry,
    set: (next: Partial<CommandContext>) => {
      context = { ...context, ...next }
    },
  }
}

describe('command registry', () => {
  it('runs a handler only while it is enabled', () => {
    const { registry, set } = setup({ hasArrangement: false, dialogOpen: false, showcase: false })
    const handler = vi.fn()
    registry.register('file.close', handler, { isEnabled: (c) => c.hasArrangement })
    registry.run('file.close')
    expect(handler).not.toHaveBeenCalled()
    set({ hasArrangement: true })
    registry.run('file.close')
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('passes the payload to the handler', () => {
    const { registry } = setup({ hasArrangement: true, dialogOpen: false, showcase: false })
    const handler = vi.fn()
    registry.register('edit.nudge', handler)
    registry.run('edit.nudge', { key: 'ArrowUp' })
    expect(handler).toHaveBeenCalledWith({ key: 'ArrowUp' })
  })

  it('reports enabled and checked commands for the menus', () => {
    const { registry } = setup({ hasArrangement: false, dialogOpen: false, showcase: false })
    registry.register('file.new', () => undefined)
    registry.register('file.close', () => undefined, { isEnabled: (c) => c.hasArrangement })
    registry.register('view.roll', () => undefined, { isChecked: () => true })
    const state = registry.menuState()
    expect(state.enabled).toContain('file.new')
    expect(state.enabled).not.toContain('file.close')
    expect(state.checked).toEqual(['view.roll'])
  })

  it('disables everything while a dialog is open', () => {
    const { registry } = setup({ hasArrangement: true, dialogOpen: true, showcase: false })
    const handler = vi.fn()
    registry.register('file.new', handler)
    expect(registry.menuState().enabled).toEqual([])
    registry.run('file.new')
    expect(handler).not.toHaveBeenCalled()
  })

  it('never enables an unregistered command', () => {
    const { registry } = setup({ hasArrangement: true, dialogOpen: false, showcase: false })
    expect(registry.menuState().enabled).toEqual([])
    expect(registry.isEnabled('view.zoomIn')).toBe(false)
  })

  it('lets a later registration replace an earlier one, and unregister', () => {
    const { registry } = setup({ hasArrangement: true, dialogOpen: false, showcase: false })
    const first = vi.fn()
    const second = vi.fn()
    registry.register('file.new', first)
    const off = registry.register('file.new', second)
    registry.run('file.new')
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
    off()
    expect(registry.isEnabled('file.new')).toBe(false)
  })
})
