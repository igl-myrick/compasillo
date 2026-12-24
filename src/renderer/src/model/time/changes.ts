// Tempo, meter and key changes are lists sorted by tick, starting at tick 0.

/** The change in force at a tick: the last one at or before it, else the first. */
export const inForce = <T extends { tick: number }>(
  changes: readonly T[],
  tick: number,
): T | undefined => changes.findLast((c) => c.tick <= tick) ?? changes[0]
