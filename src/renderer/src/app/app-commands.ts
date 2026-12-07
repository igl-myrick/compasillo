// The app's command registry, wired to the stores, and the commands that belong to
// no single screen.
import { ZOOM_STEP } from '../render/viewport'
import { useDocumentStore } from '../state/document-store'
import { useProjectStore } from '../state/project-store'
import { useSelectionStore } from '../state/selection-store'
import { useUiStore } from '../state/ui-store'
import { useViewStore } from '../state/view-store'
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
  const offView = useViewStore.subscribe(push)
  const offSelection = useSelectionStore.subscribe(push)
  push()
  return () => {
    offUi()
    offProject()
    offView()
    offSelection()
  }
}

/** Forces a menu refresh, for state that lives outside the stores the sync watches. */
export const refreshMenuState = (): void => {
  window.api.setMenuState(registry.menuState())
}

const hasArrangement = (ctx: CommandContext): boolean => ctx.hasArrangement

const view = (): ReturnType<typeof useViewStore.getState> => useViewStore.getState()

const registerViewCommands = (): void => {
  const whenOpen = { isEnabled: hasArrangement }
  registerCommand(
    'view.falling',
    () => {
      view().setOrientation('falling')
    },
    { ...whenOpen, isChecked: () => view().orientation === 'falling' },
  )
  registerCommand(
    'view.roll',
    () => {
      view().setOrientation('roll')
    },
    { ...whenOpen, isChecked: () => view().orientation === 'roll' },
  )
  registerCommand(
    'view.switch',
    () => {
      view().setOrientation(view().orientation === 'falling' ? 'roll' : 'falling')
    },
    whenOpen,
  )
  registerCommand(
    'view.zoomIn',
    () => {
      view().zoomBy(ZOOM_STEP)
    },
    whenOpen,
  )
  registerCommand(
    'view.zoomOut',
    () => {
      view().zoomBy(1 / ZOOM_STEP)
    },
    whenOpen,
  )
  registerCommand(
    'view.zoomFit',
    () => {
      view().zoomFit()
    },
    whenOpen,
  )
}

export const registerAppCommands = (): void => {
  registerCommand('file.new', () => {
    useUiStore.getState().openDialog('newArrangement')
  })
  registerCommand(
    'file.close',
    () => {
      useProjectStore.getState().closeProject()
      useDocumentStore.getState().reset()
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
  registerViewCommands()
}
