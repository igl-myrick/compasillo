// The app's command registry, wired to the stores, and the commands that belong to
// no single screen.
import { ZOOM_STEP } from '../render/viewport'
import { fileActions } from '../features/files/app-file-actions'
import { openShowcase } from '../features/showcase/open-showcase'
import { useAudioStore } from '../state/audio'
import { settleView, useFollowStore } from '../state/follow'
import { canPlay, playback } from '../state/playback'
import { useProjectStore } from '../state/project-store'
import { useSelectionStore } from '../state/selection-store'
import { commandsBlocked, useUiStore } from '../state/ui-store'
import { useViewStore } from '../state/view-store'
import { createCommandRegistry, type CommandContext } from './commands'

const context = (): CommandContext => ({
  hasArrangement: useProjectStore.getState().project !== null,
  dialogOpen: commandsBlocked(useUiStore.getState()),
  showcase: useUiStore.getState().screen === 'showcase',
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
  // Preview Note Audio's check mark; the Settings dialog changes it too.
  const offFollow = useFollowStore.subscribe(push)
  const offAudio = useAudioStore.subscribe(push)
  push()
  return () => {
    offUi()
    offProject()
    offView()
    offSelection()
    offAudio()
    offFollow()
  }
}

const hasArrangement = (ctx: CommandContext): boolean => ctx.hasArrangement
/** For what only the Editor has: its views, drawers and playhead. */
const inEditor = (ctx: CommandContext): boolean => ctx.hasArrangement && !ctx.showcase
/** Something to hear or export. */
const withNotes = (ctx: CommandContext): boolean =>
  ctx.hasArrangement && canPlay(useProjectStore.getState().project)

const view = (): ReturnType<typeof useViewStore.getState> => useViewStore.getState()

const registerViewCommands = (): void => {
  const whenOpen = { isEnabled: inEditor }
  registerCommand(
    'view.falling',
    () => {
      settleView()
      view().setOrientation('falling')
    },
    { ...whenOpen, isChecked: () => view().orientation === 'falling' },
  )
  registerCommand(
    'view.roll',
    () => {
      settleView()
      view().setOrientation('roll')
    },
    { ...whenOpen, isChecked: () => view().orientation === 'roll' },
  )
  registerCommand(
    'view.switch',
    () => {
      settleView()
      view().setOrientation(view().orientation === 'falling' ? 'roll' : 'falling')
    },
    whenOpen,
  )
  registerCommand(
    'view.zoomIn',
    () => {
      settleView()
      view().zoomBy(ZOOM_STEP)
    },
    whenOpen,
  )
  registerCommand(
    'view.zoomOut',
    () => {
      settleView()
      view().zoomBy(1 / ZOOM_STEP)
    },
    whenOpen,
  )
}

const registerShowcaseCommands = (): void => {
  const open = (at: 'beginning' | 'playhead') => (): void => {
    // Fields commit on blur, and a menu shortcut doesn't blur them.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    openShowcase('editor', at)
  }
  registerCommand('view.showcase', open('beginning'), { isEnabled: inEditor })
  registerCommand('view.showcaseFromPlayhead', open('playhead'), { isEnabled: inEditor })
}

const registerPlaybackCommands = (): void => {
  registerCommand('playback.toggle', playback.toggle, { isEnabled: withNotes })
  registerCommand(
    'playback.toStart',
    () => {
      playback.toStart()
      // Showcase has its own picture; the Editor's view stays where it was.
      if (useUiStore.getState().screen === 'editor') view().revealTick(0)
    },
    { isEnabled: hasArrangement },
  )
  registerCommand(
    'playback.goTo',
    () => {
      useUiStore.getState().openDialog('goToMeasure')
    },
    { isEnabled: inEditor },
  )
  registerCommand('view.followPlayhead', useFollowStore.getState().toggle, {
    isEnabled: inEditor,
    isChecked: () => useFollowStore.getState().on,
  })
}

export const registerAppCommands = (): void => {
  registerCommand('file.new', () => {
    // Asks about unsaved work before the New dialog opens, not after it.
    void fileActions.confirmLeave().then((ok) => {
      if (ok) useUiStore.getState().openDialog('newArrangement')
    })
  })
  registerCommand('app.settings', () => {
    useUiStore.getState().openDialog('settings')
  })
  for (const id of ['help.credits', 'help.about'] as const) {
    registerCommand(id, () => {
      useUiStore.getState().openDialog('credits')
    })
  }
  registerCommand('file.open', () => {
    void fileActions.openFromDialog()
  })
  registerCommand('file.import', () => {
    void fileActions.importMidi('editor')
  })
  registerCommand(
    'file.export',
    () => {
      void fileActions.exportMidi()
    },
    { isEnabled: withNotes },
  )
  registerCommand(
    'file.save',
    () => {
      void fileActions.save(false)
    },
    { isEnabled: hasArrangement },
  )
  registerCommand(
    'file.saveAs',
    () => {
      void fileActions.save(true)
    },
    { isEnabled: hasArrangement },
  )
  registerCommand(
    'file.close',
    () => {
      void fileActions.close()
    },
    { isEnabled: hasArrangement },
  )
  registerCommand(
    'view.project',
    () => {
      useUiStore.getState().toggleDrawer('project')
    },
    { isEnabled: inEditor },
  )
  registerCommand(
    'view.look',
    () => {
      useUiStore.getState().toggleDrawer('look')
    },
    { isEnabled: inEditor },
  )
  registerCommand(
    'help.shortcuts',
    () => {
      useUiStore.getState().toggleDrawer('shortcuts')
    },
    { isEnabled: inEditor },
  )
  registerViewCommands()
  registerShowcaseCommands()
  registerPlaybackCommands()
}
