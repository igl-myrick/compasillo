// When a recent file was last opened, in words (UI_SPEC §5). Counted in calendar days
// in local time, so something opened late last night reads "yesterday".

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole calendar days from then to now; DST shifts are absorbed by rounding. */
const calendarDays = (now: Date, then: Date): number => {
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const b = new Date(then.getFullYear(), then.getMonth(), then.getDate())
  return Math.round((a.getTime() - b.getTime()) / DAY_MS)
}

export const relativeDate = (now: Date, then: Date): string => {
  const days = calendarDays(now, then)
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days >= 2 && days <= 6) return `${String(days)} days ago`
  if (days >= 7 && days <= 13) return 'last week'
  if (days >= 14 && days <= 29) return `${String(Math.floor(days / 7))} weeks ago`
  const date = `${MONTHS[then.getMonth()] ?? ''} ${String(then.getDate())}`
  // A date ahead of today only comes from a wrong clock; the year makes that plain.
  return then.getFullYear() === now.getFullYear() && days > 0
    ? date
    : `${date}, ${String(then.getFullYear())}`
}
