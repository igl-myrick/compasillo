// Going into Showcase and back out, leaving the Editor's playhead and the window as
// they were (UI_SPEC §9).
import { showcaseTimeline } from '../../render/showcase-timeline'
import { playback } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { useSettingsStore } from '../../state/settings-store'
import { useUiStore, type ShowcaseFrom } from '../../state/ui-store'
import { fileActions } from '../files/app-file-actions'

let editorTick = 0
/** The window was full screen before Showcase opened, so it stays that way. */
let wasFullScreen = false

export const openShowcase = (
  from: ShowcaseFrom,
  at: 'beginning' | 'playhead' = 'beginning',
): void => {
  if (!useProjectStore.getState().project) return
  playback.pause()
  editorTick = playback.positionTick()
  wasFullScreen = useUiStore.getState().fullScreen
  playback.setRange(showcaseTimeline)
  if (at === 'beginning') playback.toStart()
  useUiStore.getState().openShowcase(from)
  if (useSettingsStore.getState().showcaseAutoplay) void playback.play()
}

export const leaveShowcase = (): void => {
  playback.pause()
  const ui = useUiStore.getState()
  if (ui.showcaseFrom === 'start') {
    // Asks about unsaved changes first; Cancel stays here.
    void fileActions.close()
    return
  }
  ui.setScreen('editor')
  playback.seek(editorTick)
}

/** From an import that went straight into Showcase: on to the Editor, at the beginning. */
export const continueInEditor = (): void => {
  playback.pause()
  useUiStore.getState().setScreen('editor')
  playback.seek(0)
}

// Another arrangement can open over Showcase too (a double-clicked file, File › New), so
// what Showcase borrowed goes back however it ends.
useUiStore.subscribe((ui, prev) => {
  if (prev.screen !== 'showcase' || ui.screen === 'showcase') return
  playback.setRange(null)
  // Asked for even when the window doesn't seem to be full screen: macOS reports it only
  // after its animation, and Showcase can close before that.
  if (!wasFullScreen) window.api.setFullScreen(false)
})
