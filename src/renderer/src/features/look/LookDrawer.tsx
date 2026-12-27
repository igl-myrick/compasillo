import { useState } from 'react'
import { Drawer } from '../../components/Drawer'
import { resetHandColors, setHandColor } from '../../model/commands/project'
import { COLOR_TOKENS, type HandColorKey } from '../../render/tokens'
import type { Rect } from '../../render/transform'
import { performEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useThemeStore } from '../../state/theme-store'
import { useUiStore } from '../../state/ui-store'
import { ColorPicker, PICKER_WIDTH } from './ColorPicker'
import styles from './LookDrawer.module.css'
import { ShowcaseSection } from './ShowcaseSection'

const HANDS: ReadonlyArray<{ hand: HandColorKey; label: string }> = [
  { hand: 'left', label: 'Left hand' },
  { hand: 'right', label: 'Right hand' },
  { hand: 'unassigned', label: 'Unassigned' },
]

/** Between the picker and the drawer. */
const PICKER_GAP = 12

type OpenPicker = { hand: HandColorKey; label: string; anchor: Rect; trigger: HTMLElement }

/** Left of the drawer, level with its swatch, so it covers neither the swatches nor much music. */
const besideDrawer = (swatch: HTMLElement): Rect => {
  const drawer = swatch.closest('aside')
  const stage = drawer?.offsetParent
  if (!drawer || !stage) return { x: 0, y: 0, width: 0, height: 0 }
  const origin = stage.getBoundingClientRect()
  return {
    x: drawer.offsetLeft - PICKER_WIDTH - PICKER_GAP,
    y: swatch.getBoundingClientRect().top - origin.top,
    width: 0,
    height: 0,
  }
}

/** UI_SPEC §8.2. */
export function LookDrawer(): React.JSX.Element | null {
  const track = useProjectStore((s) => s.project?.tracks[0])
  const showcase = useProjectStore((s) => s.project?.showcase)
  // The theme's colors, so the swatches follow a drag in the picker too.
  const colors = useThemeStore((s) => s.theme.colors)
  const [picker, setPicker] = useState<OpenPicker | null>(null)
  if (!track || !showcase) return null
  const trackId = track.id

  const commit = (hand: HandColorKey, color: string | null): void => {
    // Choosing the default color while it shows isn't an edit: it would only pin it.
    const pinsDefault =
      track.handColors?.[hand] === undefined && color === COLOR_TOKENS[`hand.${hand}`]
    if (!pinsDefault) performEdit(setHandColor, { trackId, hand, color })
    useThemeStore.getState().setPreview(null)
  }

  return (
    <>
      <Drawer
        title="Look"
        onClose={() => {
          useUiStore.getState().closePanel('drawer')
        }}
      >
        <section>
          <h3 className={styles.heading}>Hand colors</h3>
          {HANDS.map(({ hand, label }) => (
            <div key={hand} className={styles.row}>
              <span>{label}</span>
              <button
                type="button"
                className={styles.swatch}
                style={{ background: colors[`hand.${hand}`] }}
                aria-label={`${label} color`}
                aria-haspopup="dialog"
                aria-expanded={picker?.hand === hand}
                onClick={(e) => {
                  const trigger = e.currentTarget
                  setPicker((open) =>
                    open?.hand === hand
                      ? null
                      : { hand, label, trigger, anchor: besideDrawer(trigger) },
                  )
                }}
              />
            </div>
          ))}
          <div className={styles.reset}>
            <button
              type="button"
              className={styles.link}
              disabled={track.handColors === undefined}
              onClick={() => {
                performEdit(resetHandColors, { trackId })
              }}
            >
              Reset to defaults
            </button>
          </div>
        </section>
        <ShowcaseSection showcase={showcase} />
      </Drawer>
      {picker && (
        <ColorPicker
          key={picker.hand}
          label={picker.label}
          color={colors[`hand.${picker.hand}`]}
          anchor={picker.anchor}
          trigger={picker.trigger}
          onPreview={(color) => {
            useThemeStore
              .getState()
              .setPreview(color === null ? null : { hand: picker.hand, color })
          }}
          onCommit={(color) => {
            commit(picker.hand, color)
          }}
          onClose={() => {
            // Before the press's own focus change, so a press elsewhere still wins.
            picker.trigger.focus()
            setPicker(null)
          }}
        />
      )}
    </>
  )
}
