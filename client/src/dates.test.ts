import { describe, expect, it } from 'vitest'
import { formatDate, localToday } from './dates'

describe('dates (#73)', () => {
  it("today is the phone's own date, not UTC's", () => {
    // 00:30 on the 16th in the phone's time zone is still the 16th, whatever UTC says.
    expect(localToday(new Date(2026, 11, 16, 0, 30))).toBe('2026-12-16')
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('formats short and fixed: "Wed 16 Dec"', () => {
    expect(formatDate('2026-12-16')).toBe('Wed 16 Dec')
    expect(formatDate('2027-01-01')).toBe('Fri 1 Jan')
  })
})
