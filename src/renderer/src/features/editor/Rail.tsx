import type { CommandId } from '@shared/shortcuts'
import { runCommand } from '../../app/app-commands'
import { useTooltip } from '../../components/Button'
import { openDrawerOf, useUiStore, type DrawerId } from '../../state/ui-store'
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

function ProjectIcon(): React.JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5 7h14M5 12h14M5 17h9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function LookIcon(): React.JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
    </svg>
  )
}

const ITEMS: ReadonlyArray<{
  drawer: DrawerId
  command: CommandId
  label: string
  Icon: () => React.JSX.Element
}> = [
  { drawer: 'project', command: 'view.project', label: 'Project', Icon: ProjectIcon },
  { drawer: 'look', command: 'view.look', label: 'Look', Icon: LookIcon },
  {
    drawer: 'shortcuts',
    command: 'help.shortcuts',
    label: 'Keyboard shortcuts',
    Icon: KeyboardIcon,
  },
]

export function Rail(): React.JSX.Element {
  return (
    <nav className={styles.rail} aria-label="Panels">
      {ITEMS.map((item) => (
        <RailButton key={item.drawer} {...item} />
      ))}
    </nav>
  )
}

function RailButton({ drawer, command, label, Icon }: (typeof ITEMS)[number]): React.JSX.Element {
  const open = useUiStore((s) => openDrawerOf(s) === drawer)
  const tooltip = useTooltip(label, command)
  return (
    <button
      type="button"
      className={styles.item}
      aria-label={label}
      aria-pressed={open}
      title={tooltip}
      onClick={() => {
        runCommand(command)
      }}
    >
      <Icon />
    </button>
  )
}
