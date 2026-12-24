import { useLayoutEffect, useRef } from 'react'
import { usePointerMessageStore } from '../../state/pointer-message-store'
import { LabelText } from '../markers/LabelText'
import styles from './PointerMessage.module.css'

/**
 * A refusal's one-line reason or a hint, in the host's CSS pixels. Hidden when there is none.
 * A message that follows a drag moves on every pointer event, so its position is written
 * to the element directly and React renders only a change of text.
 */
export function PointerMessage(): React.JSX.Element | null {
  const text = usePointerMessageStore((s) => s.message?.text)
  const hint = usePointerMessageStore((s) => s.message?.hint)
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const place = (): void => {
      const { message } = usePointerMessageStore.getState()
      if (!ref.current || !message) return
      ref.current.style.left = `${String(message.x)}px`
      ref.current.style.top = `${String(message.y)}px`
    }
    place()
    return usePointerMessageStore.subscribe(place)
  }, [text, hint])

  if (text === undefined) return null
  if (hint) {
    return (
      <div ref={ref} className={`${styles.message} ${styles.hint}`}>
        <LabelText parts={hint} size={12} />
      </div>
    )
  }
  return (
    <div ref={ref} className={styles.message} role="status">
      {text}
    </div>
  )
}
