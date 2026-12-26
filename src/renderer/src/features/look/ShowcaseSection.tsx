import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { BACKGROUND_PRESETS, LIMITS } from '@shared/constants'
import { Button } from '../../components/Button'
import { Segmented } from '../../components/Segmented'
import { Toggle } from '../../components/Toggle'
import { setShowcase } from '../../model/commands/project'
import type { ShowcaseSettings } from '../../model/types'
import { BACKGROUNDS, resolveBackground, type BackgroundId } from '../../render/tokens'
import { performEdit } from '../../state/editing'
import { openShowcase } from '../showcase/open-showcase'
import { fallSpeedText } from './fall-speed-text'
import styles from './ShowcaseSection.module.css'

const BACKGROUND_NAMES: Record<BackgroundId, string> = {
  midnight: 'Midnight',
  solid: 'Solid',
  dusk: 'Dusk',
  deepSea: 'Deep sea',
  ember: 'Ember',
}

const TOGGLES = [
  { setting: 'titleCard', label: 'Title card' },
  { setting: 'noteNames', label: 'Note names' },
  { setting: 'guideLines', label: 'Guide lines' },
  { setting: 'handBars', label: 'Hand side bars' },
] as const

const EFFECTS = [
  { value: 'none', label: 'None' },
  { value: 'keyGlow', label: 'Key glow' },
] as const

const FALL_STEP = 0.5
const OWN_KEYS = /^(Arrow|Page)|^(Home|End)$/

const change = (settings: Partial<ShowcaseSettings>): void => {
  performEdit(setShowcase, settings)
}

/** Keys the slider and the radio buttons use, which would otherwise move the selected notes or the playhead. */
const keepOwnKeys = (e: KeyboardEvent): boolean => {
  if (e.ctrlKey || e.metaKey || e.altKey || !OWN_KEYS.test(e.key)) return false
  e.stopPropagation()
  return true
}

/** Every Showcase setting (UI_SPEC §8.2). They only affect Showcase. */
export function ShowcaseSection({ showcase }: { showcase: ShowcaseSettings }): React.JSX.Element {
  const shown = resolveBackground(showcase.background)
  return (
    <section className={styles.section} aria-labelledby="look-showcase">
      <h3 id="look-showcase" className={styles.heading}>
        Showcase
      </h3>
      <div className={styles.field}>
        <span id="look-background">Background</span>
        <div
          role="radiogroup"
          aria-labelledby="look-background"
          className={styles.backgrounds}
          onKeyDown={keepOwnKeys}
        >
          {BACKGROUND_PRESETS.map((id) => {
            const b = BACKGROUNDS[id]
            return (
              <label key={id} className={styles.background}>
                <input
                  type="radio"
                  name="showcase-background"
                  className={styles.swatch}
                  style={{
                    background:
                      b.kind === 'solid' ? b.color : `linear-gradient(${b.top}, ${b.bottom})`,
                  }}
                  checked={b === shown}
                  onChange={() => {
                    change({ background: id })
                  }}
                />
                {BACKGROUND_NAMES[id]}
              </label>
            )
          })}
        </div>
      </div>
      {TOGGLES.map(({ setting, label }) => (
        <Toggle
          key={setting}
          label={label}
          checked={showcase[setting]}
          onChange={(on) => {
            change({ [setting]: on })
          }}
        />
      ))}
      <div className={styles.row}>
        <span>Effect</span>
        <Segmented<ShowcaseSettings['effect']>
          ariaLabel="Effect"
          options={EFFECTS}
          value={showcase.effect}
          onChange={(effect) => {
            change({ effect })
          }}
        />
      </div>
      <FallSpeed seconds={showcase.fallSeconds} />
      <Button
        className={styles.preview}
        onClick={() => {
          openShowcase('editor')
        }}
      >
        Preview in Showcase <span aria-hidden="true">▶</span>
      </Button>
    </section>
  )
}

/** One undo step per drag, and per arrow key press however long it's held. */
function FallSpeed({ seconds }: { seconds: number }): React.JSX.Element {
  // Null when it isn't being moved: the slider then follows the project, undo included.
  const [draft, setDraft] = useState<number | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const keyHeld = useRef(false)

  const commit = (): void => {
    keyHeld.current = false
    if (draft === null) return
    if (draft !== seconds) change({ fallSeconds: draft })
    setDraft(null)
  }
  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  })
  // React's onChange is the browser's input event. Its change event is the one that says
  // a drag ended; it also comes with each repeat of a held key, which waits for keyup.
  useEffect(() => {
    const input = inputRef.current
    const onDone = (): void => {
      if (!keyHeld.current) commitRef.current()
    }
    input?.addEventListener('change', onDone)
    return () => {
      input?.removeEventListener('change', onDone)
    }
  }, [])

  const value = draft ?? seconds
  const [min, max] = LIMITS.fallSeconds
  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <span>Fall speed</span>
        <span className={styles.end}>Fast</span>
        <input
          ref={inputRef}
          type="range"
          className={styles.slider}
          style={
            { '--filled': `${String(((value - min) / (max - min)) * 100)}%` } as React.CSSProperties
          }
          aria-label="Fall speed"
          aria-valuetext={fallSpeedText(value)}
          min={min}
          max={max}
          step={FALL_STEP}
          value={value}
          onChange={(e) => {
            setDraft(Number(e.target.value))
          }}
          onKeyDown={(e) => {
            if (keepOwnKeys(e)) keyHeld.current = true
          }}
          onKeyUp={commit}
          onBlur={commit}
        />
        <span className={styles.end}>Slow</span>
      </div>
      <span className={styles.readout}>{fallSpeedText(value)}</span>
    </div>
  )
}
