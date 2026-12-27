import { expect, it } from 'vitest'
import { timeText } from './time-text'

it('shows minutes and seconds, with hours only when there are some', () => {
  expect(timeText(0)).toBe('0:00')
  expect(timeText(41.9)).toBe('0:41')
  expect(timeText(725)).toBe('12:05')
  expect(timeText(3723)).toBe('1:02:03')
})

it('never shows less than nothing', () => {
  expect(timeText(-0.4)).toBe('0:00')
})
