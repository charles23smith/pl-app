import { describe, expect, it } from 'vitest'
import type { NewWeeksCheck } from '../api/newWeeks'
import { CHECK_EVERY_MS, dismiss, isDismissed, newWeeksSummary, recentCheck, rememberCheck, signatureOf, weeksName } from './newWeeks'

const memory = () => {
  const items = new Map<string, string>()
  return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), items }
}
const week5: NewWeeksCheck = { status: 'new', weeks: [{ week: 5, label: 'Week 5' }], days: 3, exercises: 14, problems: [] }

describe('new weeks wording (#108)', () => {
  it('one week or a range', () => {
    expect(weeksName([{ week: 5 }])).toBe('Week 5')
    expect(weeksName([{ week: 5 }, { week: 6 }])).toBe('Weeks 5–6')
  })
  it('days and exercises, singular or plural', () => {
    expect(newWeeksSummary({ days: 3, exercises: 14 })).toBe('3 days, 14 exercises')
    expect(newWeeksSummary({ days: 1, exercises: 1 })).toBe('1 day, 1 exercise')
  })
})

describe('checked at most once an hour (#108)', () => {
  it('the last answer is used for an hour, per block', () => {
    const s = memory()
    rememberCheck(s, 7, week5, 1000)
    expect(recentCheck(s, 7, 1000 + CHECK_EVERY_MS - 1)).toEqual(week5)
    expect(recentCheck(s, 7, 1000 + CHECK_EVERY_MS)).toBeNull()
    expect(recentCheck(s, 8, 1000)).toBeNull()
  })
  it('a clock set back, junk stored, or storage that throws: check again', () => {
    const s = memory()
    rememberCheck(s, 7, week5, 5000)
    expect(recentCheck(s, 7, 4000)).toBeNull()
    s.items.set('pl-app:new-weeks:7', '{not json')
    expect(recentCheck(s, 7, 5000)).toBeNull()
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(recentCheck(broken, 7, 5000)).toBeNull()
    expect(() => rememberCheck(broken, 7, week5, 5000)).not.toThrow()
  })
})

describe('Not now (#108)', () => {
  it('hides the banner until a check finds something different', () => {
    const s = memory()
    rememberCheck(s, 7, week5, 1000)
    dismiss(s, 7, week5, 1000)
    expect(isDismissed(s, 7, week5)).toBe(true)
    rememberCheck(s, 7, week5, 1000 + CHECK_EVERY_MS) // the next check: the same
    expect(isDismissed(s, 7, week5)).toBe(true)
    const weeks56: NewWeeksCheck = { ...week5, weeks: [...week5.weeks, { week: 6, label: 'Week 6' }], days: 6 }
    expect(isDismissed(s, 7, weeks56)).toBe(false)
    expect(isDismissed(s, 7, { ...week5, problems: [{ cell: 'N5', where: 'Week 5 › Monday', message: 'x' }] })).toBe(false)
  })
  it('checking by hand shows it again', () => {
    const s = memory()
    dismiss(s, 7, week5, 1000)
    rememberCheck(s, 7, week5, 2000, true)
    expect(isDismissed(s, 7, week5)).toBe(false)
  })
  it('"changed" is dismissed on its own', () => {
    const s = memory()
    dismiss(s, 7, { status: 'changed' }, 1000)
    expect(isDismissed(s, 7, { status: 'changed' })).toBe(true)
    expect(isDismissed(s, 7, week5)).toBe(false)
    expect(signatureOf({ status: 'none' })).toBe('none')
  })
})
