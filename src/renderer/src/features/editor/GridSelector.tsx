import { GRID_IDS } from '@shared/constants'
import { runCommand } from '../../app/app-commands'
import { Button } from '../../components/Button'
import { Glyph } from '../../components/Glyph'
import { Select, type SelectOption } from '../../components/Select'
import type { GridId } from '../../model/grid'
import { useViewStore } from '../../state/view-store'
import { gridLabel } from './grid-choice'
import styles from './GridSelector.module.css'

const GLYPH_SIZE = 18

function GridValue({ grid }: { grid: GridId }): React.JSX.Element {
  const { glyph, triplet, name } = gridLabel(grid)
  return (
    <>
      <Glyph name={glyph} size={GLYPH_SIZE} />
      {/* The small 3 of a triplet bracket, drawn as text beside the glyph. */}
      {triplet && (
        <span aria-hidden="true" className={styles.three}>
          3
        </span>
      )}
      <span>{name}</span>
    </>
  )
}

const OPTIONS: ReadonlyArray<SelectOption<GridId>> = GRID_IDS.map((grid) => ({
  value: grid,
  label: <GridValue grid={grid} />,
  text: gridLabel(grid).name,
}))

function MagnetIcon(): React.JSX.Element {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
      <path
        d="M3 2v6a5 5 0 0 0 10 0V2h-3v6a2 2 0 0 1-4 0V2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M3 5h3M10 5h3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

/** The grid choice and the snap toggle that sits beside it. */
export function GridSelector(): React.JSX.Element {
  const grid = useViewStore((s) => s.grid)
  const snap = useViewStore((s) => s.snap)
  return (
    <div className={styles.group}>
      <Select
        value={grid}
        options={OPTIONS}
        ariaLabel={`Grid: ${gridLabel(grid).name}`}
        placement="above"
        releaseFocusOnPointerChoice
        onChange={(next) => {
          useViewStore.getState().setGrid(next)
        }}
      />
      <Button
        aria-label="Snap to grid"
        aria-pressed={snap}
        tooltip="Snap to grid"
        shortcut="grid.snap"
        variant={snap ? 'primary' : 'secondary'}
        onClick={() => {
          runCommand('grid.snap')
        }}
      >
        <MagnetIcon />
      </Button>
    </div>
  )
}
