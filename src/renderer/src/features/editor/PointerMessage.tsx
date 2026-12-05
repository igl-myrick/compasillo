import { usePointerMessageStore } from '../../state/pointer-message-store'
import styles from './PointerMessage.module.css'

/** A refusal's one-line reason, in the host's CSS pixels. Hidden when there is none. */
export function PointerMessage(): React.JSX.Element | null {
  const message = usePointerMessageStore((s) => s.message)
  if (!message) return null
  return (
    <div className={styles.message} style={{ left: message.x, top: message.y }} role="status">
      {message.text}
    </div>
  )
}
