// The warning for the 128-key layout (ARCHITECTURE_SPEC §7): most soundfonts cover a
// real piano's keys only, so the outer ones may be silent.
import type { Layout } from '../../model/types'

export const EXTENDED_WARNING = "Notes outside the soundfont's range may be silent."

/** `keyRange` is the loaded soundfont's, or null while it isn't known. */
export const showsExtendedWarning = (
  layout: Layout,
  keyRange: { low: number; high: number } | null,
): boolean => layout === 128 && (keyRange === null || keyRange.low > 0 || keyRange.high < 127)
