// Why a marker edit can't be applied (D11), shown in place of Apply. The model names
// the markers a re-bar would stack; the message names the first one by the measure
// it is at now, since the new numbering doesn't exist yet.
import type { CommandResult } from '../../model/commands/types'
import { positionAt } from '../../model/time/meter'
import type { Project } from '../../model/types'

export const markerRefusalMessage = (project: Project, result: CommandResult): string | null => {
  if (result.ok || result.reason !== 'marker-collision') return null
  const first = result.markers[0]
  if (!first) return null
  const { measure } = positionAt(project.meterChanges, first.fromTick)
  return `Would move the ${first.type} change at measure ${String(measure)} onto another`
}
