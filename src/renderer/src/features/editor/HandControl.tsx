import { useTooltip } from '../../components/Button'
import { Segmented } from '../../components/Segmented'
import { useViewStore } from '../../state/view-store'
import styles from './HandControl.module.css'

type ActiveHand = 'left' | 'right'

/** The hand new notes get (UI_SPEC §6.5): L | R, each in its hand color. */
export function HandControl(): React.JSX.Element {
  const activeHand = useViewStore((s) => s.activeHand)
  const leftTooltip = useTooltip('Left hand', 'hand.active.left')
  const rightTooltip = useTooltip('Right hand', 'hand.active.right')
  return (
    <Segmented<ActiveHand>
      ariaLabel="Active hand"
      className={styles.hands}
      value={activeHand}
      releaseFocusOnPointerChoice
      options={[
        {
          value: 'left',
          label: <span className={styles.left}>L</span>,
          ariaLabel: 'Left hand',
          tooltip: leftTooltip,
        },
        {
          value: 'right',
          label: <span className={styles.right}>R</span>,
          ariaLabel: 'Right hand',
          tooltip: rightTooltip,
        },
      ]}
      onChange={(hand) => {
        useViewStore.getState().setActiveHand(hand)
      }}
    />
  )
}
