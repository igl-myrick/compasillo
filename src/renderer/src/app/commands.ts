// One dispatch path for every command, whether it comes from a menu, a key or a
// button. A command runs only while it's enabled, and the menus show the same state.
import type { MenuState } from '@shared/ipc'
import { COMMAND_IDS, type CommandId } from '@shared/shortcuts'

export type CommandContext = { hasArrangement: boolean; dialogOpen: boolean }

export interface CommandOptions {
  isEnabled?: (ctx: CommandContext) => boolean
  /** For checkbox and radio menu items. */
  isChecked?: () => boolean
}

interface Registered extends CommandOptions {
  handler: () => void
}

// Function properties, not methods, so they can be passed around unbound.
export interface CommandRegistry {
  /** Returns a function that unregisters this handler. */
  register: (id: CommandId, handler: () => void, options?: CommandOptions) => () => void
  run: (id: CommandId) => void
  isEnabled: (id: CommandId) => boolean
  menuState: () => MenuState
}

export const createCommandRegistry = (getContext: () => CommandContext): CommandRegistry => {
  const commands = new Map<CommandId, Registered>()

  const enabledIn = (id: CommandId, ctx: CommandContext): boolean => {
    const command = commands.get(id)
    if (!command || ctx.dialogOpen) return false
    return command.isEnabled?.(ctx) ?? true
  }

  return {
    register: (id, handler, options = {}) => {
      const entry: Registered = { handler, ...options }
      commands.set(id, entry)
      return () => {
        if (commands.get(id) === entry) commands.delete(id)
      }
    },
    run: (id) => {
      if (enabledIn(id, getContext())) commands.get(id)?.handler()
    },
    isEnabled: (id) => {
      return enabledIn(id, getContext())
    },
    menuState: () => {
      const ctx = getContext()
      return {
        enabled: COMMAND_IDS.filter((id) => enabledIn(id, ctx)),
        checked: COMMAND_IDS.filter((id) => commands.get(id)?.isChecked?.() === true),
      }
    },
  }
}
