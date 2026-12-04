import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { bindingsFor, type CommandId } from '@shared/shortcuts'
import { formatBinding } from '../app/keymap'
import { useUiStore } from '../state/ui-store'
import styles from './Button.module.css'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost'

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & {
  variant?: ButtonVariant | undefined
  /** Its first binding is appended to the tooltip: "Zoom in (Ctrl+=)". */
  shortcut?: CommandId | undefined
  tooltip?: string | undefined
  children: ReactNode
}

/** The tooltip text for a control: its label plus its shortcut, if any. */
export const useTooltip = (
  tooltip: string | undefined,
  shortcut?: CommandId,
): string | undefined => {
  const platform = useUiStore((s) => s.platform)
  const labels = useUiStore((s) => s.keyLabels)
  const binding = shortcut ? bindingsFor(shortcut, platform)[0] : undefined
  if (!tooltip) return undefined
  return binding ? `${tooltip} (${formatBinding(binding, platform, labels)})` : tooltip
}

export function Button({
  variant = 'secondary',
  shortcut,
  tooltip,
  className,
  type = 'button',
  children,
  ...rest
}: Props): React.JSX.Element {
  const title = useTooltip(tooltip, shortcut)
  return (
    <button
      {...rest}
      type={type}
      title={title}
      className={[styles.button, styles[variant], className].filter(Boolean).join(' ')}
    >
      {children}
    </button>
  )
}
