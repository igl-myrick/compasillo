import { NewArrangementDialog } from '../features/new-arrangement/NewArrangementDialog'
import { StartScreen } from '../features/start/StartScreen'
import { useProjectStore } from '../state/project-store'
import { useUiStore } from '../state/ui-store'

export function App(): React.JSX.Element {
  const screen = useUiStore((s) => s.screen)
  const dialog = useUiStore((s) => s.dialog)
  const title = useProjectStore((s) => s.project?.title)
  return (
    <>
      {screen === 'editor' ? (
        // Replaced by the Editor screen in Task 11.
        <main>
          <h1>{title}</h1>
        </main>
      ) : (
        <StartScreen />
      )}
      {dialog === 'newArrangement' && <NewArrangementDialog />}
    </>
  )
}
