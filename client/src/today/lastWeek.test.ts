import { describe, expect, it } from 'vitest'
import type { LastWeekSet } from '../api/types'
import { chipsWithLastWeek, lastWeekLine, lastWeekWeights } from './lastWeek'

const set = (weight: number | null, extra: Partial<LastWeekSet> = {}): LastWeekSet => ({ weight, weightText: null, reps: 3, rpe: 8, rpeMax: null, ...extra })

describe('lastWeekLine (#109)', () => {
  it('one weight for every set', () => {
    expect(lastWeekLine([set(200), set(200), set(200)])).toBe('Last week: 200 kg × 3 @ 8')
  })
  it('per set when they differ; reps collapse when the same', () => {
    expect(lastWeekLine([set(225, { reps: 5, rpe: 7 }), set(245, { reps: 5 }), set(245, { reps: 5 })])).toBe('Last week: 225 / 245 / 245 kg × 5 @ 7 / 8 / 8')
  })
  it('a set not done is "–"', () => {
    expect(lastWeekLine([set(100), set(102.5), null])).toBe('Last week: 100 / 102.5 / – kg × 3 / 3 / – @ 8 / 8 / –')
  })
  it('a text weight as written, no kg; no RPE logged: none shown', () => {
    expect(lastWeekLine([set(null, { weightText: 'stack 12', reps: 10, rpe: null })])).toBe('Last week: stack 12 × 10')
  })
  it('an RPE range as logged', () => {
    expect(lastWeekLine([set(140, { rpe: 7, rpeMax: 8 })])).toBe('Last week: 140 kg × 3 @ 7-8')
  })
  it('done with nothing recorded', () => {
    expect(lastWeekLine([set(null, { reps: null, rpe: null })])).toBe('Last week: done')
  })
})

describe('the chips (#109)', () => {
  it("last week's weights, each once", () => {
    expect(lastWeekWeights([set(225), set(245), set(245), null])).toEqual([225, 245])
    expect(lastWeekWeights([set(null, { weightText: 'stack 12' })])).toEqual(['stack 12'])
  })
  it("marks last week's; one missing from the recent ones goes first", () => {
    expect(chipsWithLastWeek([205, 200, 195], [set(200)])).toEqual({ chips: [205, 200, 195], lastWeek: new Set(['200']) })
    expect(chipsWithLastWeek([205, 195], [set(200)])).toEqual({ chips: [200, 205, 195], lastWeek: new Set(['200']) })
    expect(chipsWithLastWeek(['stack 10'], [set(null, { weightText: 'stack 12' })])?.chips).toEqual(['stack 12', 'stack 10'])
  })
  it('nothing last week: the recent ones as they are; still loading: null', () => {
    expect(chipsWithLastWeek([100], null)).toEqual({ chips: [100], lastWeek: new Set() })
    expect(chipsWithLastWeek(null, [set(200)])).toBeNull()
  })
})
