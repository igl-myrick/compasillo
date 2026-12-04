import { runCommand } from '../../app/app-commands'
import { useTooltip } from '../../components/Button'
import { useUiStore } from '../../state/ui-store'
import styles from './Rail.module.css'

function KeyboardIcon(): React.JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <rect
        x="2"
        y="6"
        width="20"
        height="12"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M6 10h1M9.5 10h1M13 10h1M16.5 10h1M7 14h10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function Rail(): React.JSX.Element {
  const open = useUiStore((s) => s.drawer === 'shortcuts')
  const tooltip = useTooltip('Keyboard shortcuts', 'help.shortcuts')
  return (
    <nav className={styles.rail} aria-label="Panels">
      <button
        type="button"
        className={styles.item}
        aria-label="Keyboard shortcuts"
        aria-pressed={open}
        title={tooltip}
        onClick={() => {
          runCommand('help.shortcuts')
        }}
      >
        <KeyboardIcon />
      </button>
    </nav>
  )
}
