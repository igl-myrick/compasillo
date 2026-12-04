// The app's command registry, wired to the stores, and the commands that belong to
// no single screen.
import { useProjectStore } from '../state/project-store'
import { useUiStore } from '../state/ui-store'
import { createCommandRegistry, type CommandContext } from './commands'

const context = (): CommandContext => ({
  hasArrangement: useProjectStore.getState().project !== null,
  dialogOpen: useUiStore.getState().dialog !== null,
})

const registry = createCommandRegistry(context)

export const registerCommand = registry.register
export const runCommand = registry.run
export const isCommandEnabled = registry.isEnabled

/** Pushes the menu state to main whenever the stores change. */
export const startCommandSync = (): (() => void) => {
  let last = ''
  const push = (): void => {
    const state = registry.menuState()
    const key = JSON.stringify(state)
    if (key === last) return
    last = key
    window.api.setMenuState(state)
  }
  const offUi = useUiStore.subscribe(push)
  const offProject = useProjectStore.subscribe(push)
  push()
  return () => {
    offUi()
    offProject()
  }
}

/** Forces a menu refresh, for state that lives outside the stores the sync watches. */
export const refreshMenuState = (): void => {
  window.api.setMenuState(registry.menuState())
}

const hasArrangement = (ctx: CommandContext): boolean => ctx.hasArrangement

export const registerAppCommands = (): void => {
  registerCommand('file.new', () => {
    useUiStore.getState().openDialog('newArrangement')
  })
  registerCommand(
    'file.close',
    () => {
      useProjectStore.getState().closeProject()
      useUiStore.getState().setScreen('start')
    },
    { isEnabled: hasArrangement },
  )
  registerCommand(
    'help.shortcuts',
    () => {
      useUiStore.getState().toggleDrawer('shortcuts')
    },
    { isEnabled: hasArrangement },
  )
  registerCommand('edit.deselect', () => {
    // Selection arrives in slice 4; for now Esc only closes an open drawer.
    useUiStore.getState().closeDrawer()
  })
}
