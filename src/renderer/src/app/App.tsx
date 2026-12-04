import { StartScreen } from '../features/start/StartScreen'
import { useProjectStore } from '../state/project-store'
import { useUiStore } from '../state/ui-store'

export function App(): React.JSX.Element {
  const screen = useUiStore((s) => s.screen)
  const title = useProjectStore((s) => s.project?.title)
  if (screen === 'editor') {
    // Replaced by the Editor screen in Task 11.
    return (
      <main>
        <h1>{title}</h1>
      </main>
    )
  }
  return <StartScreen />
}
