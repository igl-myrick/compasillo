import { usePointerMessageStore } from '../../state/pointer-message-store'
import { LabelText } from '../markers/LabelText'
import styles from './PointerMessage.module.css'

/** A refusal's one-line reason or a hint, in the host's CSS pixels. Hidden when there is none. */
export function PointerMessage(): React.JSX.Element | null {
  const message = usePointerMessageStore((s) => s.message)
  if (!message) return null
  if (message.hint) {
    return (
      <div
        className={`${styles.message} ${styles.hint}`}
        style={{ left: message.x, top: message.y }}
      >
        <LabelText parts={message.hint} size={12} />
      </div>
    )
  }
  return (
    <div className={styles.message} style={{ left: message.x, top: message.y }} role="status">
      {message.text}
    </div>
  )
}
