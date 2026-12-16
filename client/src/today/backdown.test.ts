import { describe, expect, it } from 'vitest'
import type { DayExercise, WorkoutSet } from '../api/types'
import { backdownOptions, backdownView, joinWeights, topSetWeight } from './backdown'

const show = (top: number, low: number, high = low) => backdownOptions(top, low, high).map((o) => `${o.weight} (${o.pct}%)`)

describe('backdownOptions (#66)', () => {
  it("two options, one each side of the target, each with its real %", () => {
    expect(show(180, 12)).toEqual(['157.5 (12.5%)', '160 (11.1%)']) // 158.4
  })

  it('one option when the target is within 0.5 kg of a step', () => {
    expect(show(185, 15)).toEqual(['157.5 (14.9%)']) // 157.25
    expect(show(200, 10)).toEqual(['180 (10%)']) // exact
    expect(show(205, 12)).toEqual(['180 (12.2%)']) // 180.4: 0.4 kg off
  })

  it('0.5 kg is the edge: 0.5 off is one option, 0.6 off is two', () => {
    expect(show(100, 42)).toEqual(['57.5 (42.5%)']) // 58: 0.5 kg over 57.5
    expect(show(100, 41.9)).toEqual(['57.5 (42.5%)', '60 (40%)']) // 58.1: 0.6 kg over
  })

  it('a % range: every step inside it', () => {
    expect(show(300, 12, 14)).toEqual(['260 (13.3%)', '262.5 (12.5%)']) // 258 to 264
  })

  it('…at most 3: lightest, middle, heaviest', () => {
    expect(show(200, 10, 20)).toEqual(['160 (20%)', '170 (15%)', '180 (10%)']) // 160 to 180: 9 steps
  })

  it('…and the nearest step to each end when none falls inside', () => {
    expect(show(100, 12, 13)).toEqual(['87.5 (12.5%)']) // 87 to 88: 87.5 is inside
    expect(show(60, 12, 13)).toEqual(['52.5 (12.5%)']) // 52.2 to 52.8: 52.5 inside
    expect(show(50, 12, 13)).toEqual(['42.5 (15%)', '45 (10%)']) // 43.5 to 44: none inside
  })

  it('a step that floating point puts a hair under is still that step', () => {
    expect(show(250, 7, 8)).toEqual(['230 (8%)', '232.5 (7%)']) // 250 × 0.93 = 232.49999…
  })

  it('nothing for a top set of 0, and never 0 kg', () => {
    expect(show(0, 12)).toEqual([])
    expect(show(2.5, 80)).toEqual([]) // 0.5 kg rounds to 0
  })
})

const set = (setNo: number, weight: number | null): WorkoutSet =>
  ({ id: setNo, setNo, prescription: '1x6@8', targetReps: 6, targetRepsMax: null, targetRpe: 8, targetRpeMax: null, targetPct: null, weight, reps: null, rpe: null, completed: weight !== null }) as WorkoutSet
const row = (id: number, name: string, sets: WorkoutSet[], backdown: DayExercise['backdown'] = null): DayExercise =>
  ({ dayExerciseId: id, exerciseId: id, name, category: 'squat', position: id, coachNote: null, notes: null, loggedText: null, sets, sheet: null, backdown }) as DayExercise

describe('topSetWeight (#66)', () => {
  const top = row(1, 'Low Bar Squat', [set(1, 175), set(2, 180), set(3, null)])
  it('the heaviest saved set, unless one was chosen', () => {
    expect(topSetWeight(top, null)).toBe(180)
    expect(topSetWeight(top, 1)).toBe(175)
  })
  it('none when nothing is saved, or the chosen set has no weight', () => {
    expect(topSetWeight(row(1, 'x', [set(1, null)]), null)).toBeNull()
    expect(topSetWeight(top, 3)).toBeNull()
    expect(topSetWeight(undefined, null)).toBeNull()
  })
})

describe('backdownView (#66)', () => {
  const b = (topRowId: number | null) => ({ pctLow: 12, pctHigh: 12, topRowId, topSetNo: null, guessed: true })
  it('the card line, once the top set has a weight', () => {
    const day = [row(1, 'Low Bar Squat', [set(1, 180)]), row(2, 'Low Bar Squat', [set(1, null)], b(1))]
    expect(backdownView(day[1], day)?.line).toBe('−12% of 180: 157.5 or 160')
  })
  it('until then, which row to log', () => {
    const day = [row(1, 'Low Bar Squat', [set(1, null)]), row(2, 'Low Bar Squat', [set(1, null)], b(1))]
    expect(backdownView(day[1], day)?.line).toBe('−12% of Low Bar Squat 1x6@8: log it to see the weights')
  })
  it('no top row: asks for one', () => {
    const day = [row(2, 'Lat Pulldown', [set(1, null)], b(null))]
    expect(backdownView(day[0], day)?.line).toBe('−12% of the top set: not chosen yet')
  })
  it('null for a row that is not a backdown', () => {
    const day = [row(1, 'Low Bar Squat', [set(1, 180)])]
    expect(backdownView(day[0], day)).toBeNull()
  })
  it('joins weights the way it reads', () => {
    expect(joinWeights([{ weight: 155, pct: 0 }, { weight: 157.5, pct: 0 }, { weight: 160, pct: 0 }])).toBe('155, 157.5 or 160')
  })
})
