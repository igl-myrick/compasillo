import { inForce } from '../../model/time/changes'
import { addMeterChange, changeMeterChange } from '../../model/commands/markers'
import type { Meter } from '../../model/types'
import { performEdit, tryEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useUiStore, type MarkerPopover } from '../../state/ui-store'
import { MeterEditor } from '../meter-editor/MeterEditor'
import { removeMarker } from './marker-actions'
import { markerRefusalMessage } from './marker-refusal'

type EditorPopover = Extract<MarkerPopover, { existing: boolean }>

const close = (): void => {
  useUiStore.getState().closeMarkerPopover()
}

/** The meter editor (UI_SPEC §7.3) for a change on a measure line. */
export function MeterChangeDialog({
  popover,
}: {
  popover: EditorPopover
}): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  if (!project) return null
  const { tick, measure, existing } = popover
  const initial: Meter = inForce(project.meterChanges, tick) ?? {
    numerator: 4,
    denominator: 4,
  }
  const command = existing ? changeMeterChange : addMeterChange

  return (
    <MeterEditor
      initial={{
        numerator: initial.numerator,
        denominator: initial.denominator,
        ...(initial.groups && { groups: initial.groups }),
      }}
      title={`Meter · measure ${String(measure)}`}
      onApply={(meter) => {
        if (performEdit(command, { tick, meter }).ok) close()
      }}
      onCancel={close}
      refusalFor={(meter) => markerRefusalMessage(project, tryEdit(command, { tick, meter }))}
      {...(existing &&
        tick !== 0 && {
          onRemove: () => {
            const result = removeMarker('meter', tick)
            if (result.ok) close()
            return markerRefusalMessage(project, result)
          },
        })}
    />
  )
}
