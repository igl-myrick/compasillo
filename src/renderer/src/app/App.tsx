import { EditorScreen } from '../features/editor/EditorScreen'
import { GoToMeasureDialog } from '../features/go-to-measure/GoToMeasureDialog'
import { NewArrangementDialog } from '../features/new-arrangement/NewArrangementDialog'
import { SettingsDialog } from '../features/settings/SettingsDialog'
import { StartScreen } from '../features/start/StartScreen'
import { useUiStore } from '../state/ui-store'

export function App(): React.JSX.Element {
  const screen = useUiStore((s) => s.screen)
  const dialog = useUiStore((s) => s.dialog)
  return (
    <>
      {screen === 'editor' ? <EditorScreen /> : <StartScreen />}
      {dialog === 'newArrangement' && <NewArrangementDialog />}
      {dialog === 'goToMeasure' && <GoToMeasureDialog />}
      {dialog === 'settings' && <SettingsDialog />}
    </>
  )
}
