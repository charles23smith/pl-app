import { describe, expect, it } from 'vitest'
import type { Category, DayExercise } from '../api/types'
import { checklistOrder, groupByLift, tabToShow } from './liftGroups'

let nextId = 1
const row = (name: string, category: Category, position: number): DayExercise => ({
  dayExerciseId: nextId++,
  exerciseId: nextId,
  name,
  category,
  position,
  coachNote: null,
  notes: null,
  loggedText: null,
  sets: [],
  sheet: null,
  backdown: null,
  lastWeek: null,
  categoryUnsure: false,
})

// A coach's day, in sheet order: an accessory first, then bench, then a top set and back-off for deadlift.
const day = [
  row('Belt Squat', 'accessory', 1),
  row('Comp Bench', 'bench', 2),
  row('Comp Deadlift', 'deadlift', 3),
  row('TBar Row', 'accessory', 4),
  row('Comp Deadlift', 'deadlift', 5),
  row('Low Bar Squat', 'squat', 6),
]
const names = (rows: DayExercise[]) => rows.map((r) => `${r.name} #${r.position}`)

describe('checklistOrder', () => {
  it('puts squat, bench and deadlift first and accessories last, keeping the coach order in each', () => {
    expect(names(checklistOrder(day))).toEqual([
      'Low Bar Squat #6',
      'Comp Bench #2',
      'Comp Deadlift #3',
      'Comp Deadlift #5',
      'Belt Squat #1',
      'TBar Row #4',
    ])
  })

  it('uses the coach order even if the rows arrive out of order', () => {
    expect(names(checklistOrder([...day].reverse()))).toEqual(names(checklistOrder(day)))
  })

  it('a day of only accessories stays as it is', () => {
    const accessories = [row('Leg Press', 'accessory', 1), row('Curl', 'accessory', 2)]
    expect(names(checklistOrder(accessories))).toEqual(['Leg Press #1', 'Curl #2'])
  })

  it('an empty day is empty', () => {
    expect(checklistOrder([])).toEqual([])
  })
})

describe('groupByLift', () => {
  it('makes a group per lift the day has, in squat, bench, deadlift, accessories order', () => {
    expect(groupByLift(day).map((g) => [g.label, g.exercises.length])).toEqual([
      ['Squat', 1],
      ['Bench', 1],
      ['Deadlift', 2],
      ['Accessories', 2],
    ])
  })

  it('leaves out lifts the day does not have (a deload day of squat and bench)', () => {
    const deload = [row('Low Bar Squat', 'squat', 1), row('Comp Bench', 'bench', 2)]
    expect(groupByLift(deload).map((g) => g.category)).toEqual(['squat', 'bench'])
  })

  it('a day of only accessories has one group', () => {
    expect(groupByLift([row('Curl', 'accessory', 1)]).map((g) => g.label)).toEqual(['Accessories'])
  })
})

describe('tabToShow', () => {
  const groups = groupByLift([row('Comp Bench', 'bench', 1), row('Curl', 'accessory', 2)])

  it('keeps the chosen tab when the day has it', () => {
    expect(tabToShow(groups, 'accessory')).toBe('accessory')
  })

  it('falls back to the first tab when the day does not have it, or nothing was chosen', () => {
    expect(tabToShow(groups, 'squat')).toBe('bench')
    expect(tabToShow(groups, null)).toBe('bench')
  })

  it('is null for a day with no rows', () => {
    expect(tabToShow([], 'squat')).toBeNull()
  })
})
