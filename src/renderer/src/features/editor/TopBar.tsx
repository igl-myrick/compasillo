import { runCommand } from '../../app/app-commands'
import { Button, useTooltip } from '../../components/Button'
import { Segmented } from '../../components/Segmented'
import type { Orientation } from '../../render/transform'
import { useIsDirty } from '../../state/document-store'
import { useProjectStore } from '../../state/project-store'
import { useViewStore } from '../../state/view-store'
import styles from './TopBar.module.css'

const VIEWS = [
  { value: 'falling', label: 'Falling' },
  { value: 'roll', label: 'Roll' },
] as const

export function TopBar(): React.JSX.Element {
  const title = useProjectStore((s) => s.project?.title ?? '')
  const dirty = useIsDirty()
  const orientation = useViewStore((s) => s.orientation)
  const viewTooltip = useTooltip('Switch view', 'view.switch')
  return (
    <header className={styles.bar}>
      <Button
        variant="ghost"
        onClick={() => {
          runCommand('file.close')
        }}
      >
        <span aria-hidden="true">‹</span> Start
      </Button>
      <h1 className={styles.title}>{title}</h1>
      {dirty && (
        <span
          className={styles.dot}
          role="img"
          aria-label="Unsaved changes"
          data-testid="unsaved-dot"
        />
      )}
      <span className={styles.spacer} />
      <Segmented<Orientation>
        ariaLabel="View"
        tooltip={viewTooltip}
        options={VIEWS}
        value={orientation}
        releaseFocusOnPointerChoice
        onChange={(v) => {
          runCommand(v === 'falling' ? 'view.falling' : 'view.roll')
        }}
      />
      <Button
        variant="primary"
        tooltip="Showcase"
        shortcut="view.showcase"
        onClick={() => {
          runCommand('view.showcase')
        }}
      >
        Showcase <span aria-hidden="true">▶</span>
      </Button>
    </header>
  )
}
