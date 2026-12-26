/**
 * Centers a 1 CSS px line on whole device pixels so it stays crisp, and keeps it
 * fully inside [0, extent] so a line on the edge is not half clipped.
 */
export const snapLine = (c: number, dpr: number, extent: number): { at: number; width: number } => {
  const devWidth = Math.max(1, Math.round(dpr))
  const half = devWidth / 2
  const centerDev = Math.round(c * dpr - half) + half
  const clamped = Math.min(Math.max(centerDev, half), extent * dpr - half)
  return { at: clamped / dpr, width: devWidth / dpr }
}
