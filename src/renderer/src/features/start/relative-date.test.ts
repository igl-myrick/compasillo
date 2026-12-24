import { describe, expect, it } from 'vitest'
import { relativeDate } from './relative-date'

// Local times, as the start screen shows them.
const now = new Date(2026, 3, 13, 9, 30) // 13 April 2026, 09:30
const daysAgo = (n: number, hour = 12) => new Date(2026, 3, 13 - n, hour)

describe('relativeDate', () => {
  it('today, including earlier the same day and a moment ahead (clock skew)', () => {
    expect(relativeDate(now, new Date(2026, 3, 13, 0, 5))).toBe('today')
    expect(relativeDate(now, new Date(2026, 3, 13, 9, 31))).toBe('today')
  })

  it('counts calendar days, not 24-hour periods', () => {
    expect(relativeDate(now, new Date(2026, 3, 12, 23, 50))).toBe('yesterday')
    expect(relativeDate(now, daysAgo(1, 1))).toBe('yesterday')
  })

  it('days, then weeks', () => {
    expect(relativeDate(now, daysAgo(2))).toBe('2 days ago')
    expect(relativeDate(now, daysAgo(3))).toBe('3 days ago')
    expect(relativeDate(now, daysAgo(6))).toBe('6 days ago')
    expect(relativeDate(now, daysAgo(7))).toBe('last week')
    expect(relativeDate(now, daysAgo(8))).toBe('last week')
    expect(relativeDate(now, daysAgo(13))).toBe('last week')
    expect(relativeDate(now, daysAgo(14))).toBe('2 weeks ago')
    expect(relativeDate(now, daysAgo(20))).toBe('2 weeks ago')
    expect(relativeDate(now, daysAgo(29))).toBe('4 weeks ago')
  })

  it('older dates this year show the month and day', () => {
    expect(relativeDate(now, new Date(2026, 2, 4))).toBe('Mar 4')
    expect(relativeDate(now, daysAgo(40))).toBe('Mar 4')
  })

  it('another year adds the year', () => {
    expect(relativeDate(now, new Date(2025, 2, 4))).toBe('Mar 4, 2025')
    expect(relativeDate(now, new Date(2025, 11, 31))).toBe('Dec 31, 2025')
  })

  it('a date in a later year (a wrong clock) shows the date', () => {
    expect(relativeDate(now, new Date(2027, 0, 2))).toBe('Jan 2, 2027')
  })
})
