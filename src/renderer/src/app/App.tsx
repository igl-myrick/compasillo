import { CreditsDialog } from '../features/credits/CreditsDialog'
import { EditorScreen } from '../features/editor/EditorScreen'
import { GoToMeasureDialog } from '../features/go-to-measure/GoToMeasureDialog'
import { NewArrangementDialog } from '../features/new-arrangement/NewArrangementDialog'
import { SettingsDialog } from '../features/settings/SettingsDialog'
import { ShowcaseScreen } from '../features/showcase/ShowcaseScreen'
import { StartScreen } from '../features/start/StartScreen'
import { useUiStore } from '../state/ui-store'

export function App(): React.JSX.Element {
  const screen = useUiStore((s) => s.screen)
  const dialog = useUiStore((s) => s.dialog)
  return (
    <>
      {screen === 'start' && <StartScreen />}
      {screen === 'editor' && <EditorScreen />}
      {screen === 'showcase' && <ShowcaseScreen />}
      {dialog === 'newArrangement' && <NewArrangementDialog />}
      {dialog === 'goToMeasure' && <GoToMeasureDialog />}
      {dialog === 'settings' && <SettingsDialog />}
      {dialog === 'credits' && <CreditsDialog />}
    </>
  )
}
