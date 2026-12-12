import { runCommand } from '../../app/app-commands'
import { Button } from '../../components/Button'
import { canRedo, canUndo } from '../../model/history'
import { useProjectStore } from '../../state/project-store'
import { GridSelector } from './GridSelector'
import { HandControl } from './HandControl'
import { NewNoteLength } from './NewNoteLength'
import styles from './BottomBar.module.css'

// Transport, position and tempo join this bar in later slices.
export function BottomBar(): React.JSX.Element {
  const undoable = useProjectStore((s) => canUndo(s.history))
  const redoable = useProjectStore((s) => canRedo(s.history))
  return (
    <footer className={styles.bar}>
      <GridSelector />
      <NewNoteLength />
      <HandControl />
      <span className={styles.spacer} />
      <Button
        aria-label="Undo"
        tooltip="Undo"
        shortcut="edit.undo"
        disabled={!undoable}
        onClick={() => {
          runCommand('edit.undo')
        }}
      >
        ↶
      </Button>
      <Button
        aria-label="Redo"
        tooltip="Redo"
        shortcut="edit.redo"
        disabled={!redoable}
        onClick={() => {
          runCommand('edit.redo')
        }}
      >
        ↷
      </Button>
      <Button
        aria-label="Zoom out"
        tooltip="Zoom out"
        shortcut="view.zoomOut"
        onClick={() => {
          runCommand('view.zoomOut')
        }}
      >
        −
      </Button>
      <Button
        aria-label="Zoom in"
        tooltip="Zoom in"
        shortcut="view.zoomIn"
        onClick={() => {
          runCommand('view.zoomIn')
        }}
      >
        +
      </Button>
    </footer>
  )
}
