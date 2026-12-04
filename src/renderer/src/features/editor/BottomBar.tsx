import { runCommand } from '../../app/app-commands'
import { Button } from '../../components/Button'
import styles from './BottomBar.module.css'

// Transport, position, tempo, grid, hands and undo join this bar in later slices.
export function BottomBar(): React.JSX.Element {
  return (
    <footer className={styles.bar}>
      <span className={styles.spacer} />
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
