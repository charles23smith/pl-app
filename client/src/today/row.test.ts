import { describe, expect, it } from 'vitest'
import type { WorkoutSet } from '../api/types'
import { formatRowLogged, formatRowTarget, rowProgress } from './format'
import { initialRowFields, isAsPrescribed, parseRowForm, prescribedRpe, type RowFields, switchMode } from './rowForm'

let nextId = 1
// A set with nothing logged; override what a test needs.
const set = (over: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: nextId++,
  setNo: 1,
  prescription: null,
  targetReps: 5,
  targetRepsMax: null,
  targetRpe: null,
  targetRpeMax: null,
  targetPct: null,
  targetWeight: null,
  weight: null,
  weightText: null,
  reps: null,
  rpe: null,
  rpeMax: null,
  completed: false,
  ...over,
})
const sets = (n: number, over: Partial<WorkoutSet> = {}) => Array.from({ length: n }, (_, i) => set({ setNo: i + 1, ...over }))

describe('formatRowTarget', () => {
  it("shows the sheet's prescription exactly as written", () => {
    expect(formatRowTarget(sets(3, { prescription: '3x10@9', targetReps: 10, targetRpe: 9 }))).toBe('3x10@9')
    expect(formatRowTarget(sets(1, { prescription: '1x1@10kg more than top', targetReps: 1 }))).toBe('1x1@10kg more than top')
  })

  it('writes days built by hand the same way: sets x reps @ intensity', () => {
    expect(formatRowTarget(sets(5, { targetPct: 75 }))).toBe('5x5 @ 75%')
    expect(formatRowTarget(sets(3, { targetReps: 8, targetRpe: 7 }))).toBe('3x8 @ RPE 7')
    expect(formatRowTarget(sets(3, { targetReps: 8, targetRepsMax: 10, targetRpe: 8, targetRpeMax: 9 }))).toBe('3x8–10 @ RPE 8–9')
    expect(formatRowTarget(sets(2))).toBe('2x5')
    expect(formatRowTarget(sets(2, { targetReps: null }))).toBe('2 sets')
  })

  it('lists each part of a block imported before rows were kept apart', () => {
    const merged = [set({ prescription: '1x1@8' }), ...sets(2, { prescription: '2x4@-14%' })]
    expect(formatRowTarget(merged)).toBe('1x1@8, 2x4@-14%')
    expect(formatRowTarget([set({ targetReps: 1, targetRpe: 8 }), ...sets(3, { targetPct: 80 })])).toBe('1x1 @ RPE 8, 3x5 @ 80%')
  })

  it('says so when there are no sets', () => {
    expect(formatRowTarget([])).toBe('No target')
  })
})

describe('formatRowLogged', () => {
  it('is null when nothing is logged', () => {
    expect(formatRowLogged(sets(3))).toBeNull()
  })

  it('one weight for every set is written once, like "130" in the sheet', () => {
    expect(formatRowLogged(sets(3, { weight: 130, reps: 5, completed: true }))).toBe('130 kg')
  })

  it('different weights are written per set, like "225/245/245"', () => {
    const row = [set({ weight: 225, reps: 5, rpe: 8 }), set({ weight: 245, reps: 5, rpe: 8 }), set({ weight: 245, reps: 5, rpe: 8 })]
    expect(formatRowLogged(row)).toBe('225/245/245 kg @ 8')
  })

  it('a set not done shows as a dash', () => {
    expect(formatRowLogged([set({ weight: 225, reps: 5 }), set({ weight: 245, reps: 5 }), set()])).toBe('225/245/– kg')
  })

  it('shows reps only when they differ from the target, or when there is no weight', () => {
    expect(formatRowLogged([set({ weight: 100, reps: 5 }), set({ weight: 100, reps: 4 })])).toBe('100 kg × 5/4')
    expect(formatRowLogged(sets(3, { targetReps: 10, reps: 10, completed: true }))).toBe('× 10')
  })

  it('shows half kilos and RPEs as written', () => {
    expect(formatRowLogged(sets(2, { weight: 142.5, reps: 5, rpe: 7.5 }))).toBe('142.5 kg @ 7.5')
  })

  it('an RPE range as logged, not its higher end (#63)', () => {
    expect(formatRowLogged(sets(2, { weight: 130, reps: 5, rpe: 7, rpeMax: 8 }))).toBe('130 kg @ 7–8')
  })
})

describe('rowProgress', () => {
  it('counts the done sets', () => {
    expect(rowProgress([set({ completed: true }), set(), set({ completed: true })])).toEqual({ done: 2, total: 3 })
  })
})

describe('initialRowFields', () => {
  it('starts with one weight for every set, and reps at the target', () => {
    expect(initialRowFields(sets(3, { targetReps: 8 }))).toMatchObject({ mode: 'same', weight: '', reps: '8', rpe: '' })
  })

  it("starts at the coach's weight when the sheet gives one, until something is logged (#64)", () => {
    expect(initialRowFields(sets(3, { targetWeight: 110 }))).toMatchObject({ mode: 'same', weight: '110' })
    expect(initialRowFields(sets(2, { targetWeight: 107.5 }))).toMatchObject({ weights: ['107.5', '107.5'] })
    const started = [set({ targetWeight: 110, weight: 112.5, completed: true }), set({ targetWeight: 110 })]
    expect(initialRowFields(started)).toMatchObject({ mode: 'each', weights: ['112.5', ''] })
  })

  it('shows what was logged with one weight', () => {
    expect(initialRowFields(sets(3, { weight: 130, reps: 6, rpe: 8, completed: true }))).toMatchObject({
      mode: 'same',
      weight: '130',
      reps: '6',
      rpe: '8',
    })
  })

  it('opens per set when the weights differ, so nothing logged is flattened', () => {
    const row = [set({ weight: 225 }), set({ weight: 245 }), set({ weight: 245 })]
    expect(initialRowFields(row)).toMatchObject({ mode: 'each', weights: ['225', '245', '245'] })
  })

  it('opens per set when only some sets are done', () => {
    const row = [set({ weight: 200, completed: true }), set({ weight: 200, completed: true }), set()]
    expect(initialRowFields(row)).toMatchObject({ mode: 'each', weights: ['200', '200', ''] })
  })

  it('an RPE range opens as typed: "7-8" (#63)', () => {
    expect(initialRowFields(sets(2, { weight: 130, rpe: 7, rpeMax: 8, completed: true })).rpe).toBe('7-8')
  })

  it('a single set never opens per set', () => {
    expect(initialRowFields([set({ weight: 100, completed: true })]).mode).toBe('same')
  })
})

describe('"As prescribed" RPE (#63)', () => {
  const at = (targetRpe: number | null, targetRpeMax: number | null = null) => sets(2, { targetRpe, targetRpeMax })

  it('the prescribed RPE exactly as written: one, a range, a half', () => {
    expect(prescribedRpe(at(8))).toBe('8')
    expect(prescribedRpe(at(8, 8))).toBe('8')
    expect(prescribedRpe(at(7, 8))).toBe('7-8')
    expect(prescribedRpe(at(8.5))).toBe('8.5')
  })

  it('none when the prescription has no RPE (a %, kg or free text)', () => {
    expect(prescribedRpe(at(null))).toBeNull()
    expect(isAsPrescribed('8', at(null))).toBe(false)
  })

  it('pressed while the box says it, however it was typed', () => {
    expect(isAsPrescribed('7-8', at(7, 8))).toBe(true)
    expect(isAsPrescribed(' 7 – 8 ', at(7, 8))).toBe(true)
    expect(isAsPrescribed('8', at(8))).toBe(true)
  })

  it('not pressed for anything else: another RPE, its higher end alone, empty, nonsense', () => {
    for (const rpe of ['8', '7', '7-8.5', '', 'abc']) expect(isAsPrescribed(rpe, at(7, 8)), rpe).toBe(false)
  })
})

describe('switchMode', () => {
  const fields: RowFields = { mode: 'same', weight: '130', weights: ['', '', ''], reps: '5', rpe: '' }

  it('copies the one weight into every set', () => {
    expect(switchMode(fields)).toMatchObject({ mode: 'each', weights: ['130', '130', '130'] })
  })

  it('switching back keeps the first weight given', () => {
    expect(switchMode({ ...fields, mode: 'each', weights: ['', '245', '250'] })).toMatchObject({ mode: 'same', weight: '245' })
  })
})

describe('parseRowForm', () => {
  const row = sets(3, { targetReps: 5 })
  const same = (over: Partial<RowFields> = {}): RowFields => ({ mode: 'same', weight: '130', weights: [], reps: '5', rpe: '8', ...over })
  const each = (weights: string[], over: Partial<RowFields> = {}): RowFields => ({ mode: 'each', weight: '', weights, reps: '5', rpe: '8', ...over })

  it('one weight: every set gets it and is done', () => {
    const r = parseRowForm(same(), row, true)
    expect(r).toEqual({ ok: true, sets: row.map((s) => ({ id: s.id, weight: 130, weightText: null, reps: 5, rpe: 8, rpeMax: null, completed: true })) })
  })

  it('one empty weight still marks the row done (a bodyweight exercise)', () => {
    const r = parseRowForm(same({ weight: '', rpe: '' }), row, true)
    expect(r.ok && r.sets.every((s) => s.completed && s.weight === null && s.reps === 5)).toBe(true)
  })

  it('a weight per set: in order, and an empty box is a set not done', () => {
    const r = parseRowForm(each(['225', '245', '']), row, true)
    expect(r).toEqual({
      ok: true,
      sets: [
        { id: row[0].id, weight: 225, weightText: null, reps: 5, rpe: 8, rpeMax: null, completed: true },
        { id: row[1].id, weight: 245, weightText: null, reps: 5, rpe: 8, rpeMax: null, completed: true },
        { id: row[2].id, weight: null, weightText: null, reps: null, rpe: null, rpeMax: null, completed: false },
      ],
    })
  })

  it('a weight per set with every box empty asks for one', () => {
    expect(parseRowForm(each(['', '', '']), row, true)).toEqual({
      ok: false,
      error: 'Enter a weight for at least one set, or use one weight for every set.',
    })
  })

  it('"Mark not done" keeps what was typed and marks every set not done', () => {
    const r = parseRowForm(same(), row, false)
    expect(r.ok && r.sets.every((s) => !s.completed && s.weight === 130)).toBe(true)
    const r2 = parseRowForm(each(['225', '', '']), row, false)
    expect(r2.ok && r2.sets.map((s) => [s.weight, s.completed])).toEqual([
      [225, false],
      [null, false],
      [null, false],
    ])
  })

  it('says which set has a bad weight', () => {
    expect(parseRowForm(each(['225', 'abc', '']), row, true)).toEqual({ ok: false, error: 'Set 2: Weight must be 0–2000 kg, in steps of 0.5.' })
  })

  it('checks reps and RPE once for the row', () => {
    expect(parseRowForm(same({ reps: '5.5' }), row, true)).toEqual({ ok: false, error: 'Reps must be a whole number from 0 to 100.' })
    const bad = { ok: false, error: 'RPE must be 1–10 in steps of 0.5, or a range like 7-8.' }
    for (const rpe of ['11', '7.3', '8-7', '7-11', '7-8-9', 'abc', '-8']) expect(parseRowForm(each(['100'], { rpe }), row, true), rpe).toEqual(bad)
  })

  it('an RPE range is kept as a range: "7-8" is rpe 7 to 8, not 8 (#63)', () => {
    const rpes = (rpe: string) => {
      const r = parseRowForm(same({ rpe }), row, true)
      return r.ok ? [r.sets[0].rpe, r.sets[0].rpeMax] : r.error
    }
    expect(rpes('7-8')).toEqual([7, 8])
    expect(rpes('7 – 8')).toEqual([7, 8])
    expect(rpes('6-6,5')).toEqual([6, 6.5])
    expect(rpes('8-8')).toEqual([8, null])
    expect(rpes('8.5')).toEqual([8.5, null])
    expect(rpes('')).toEqual([null, null])
    const r = parseRowForm(each(['100', ''], { rpe: '7-8' }), row.slice(0, 2), true)
    expect(r.ok && r.sets.map((s) => [s.rpe, s.rpeMax])).toEqual([[7, 8], [null, null]]) // a set not done keeps none
  })

  it('accepts a comma as the decimal point', () => {
    const r = parseRowForm(same({ weight: '142,5' }), row, true)
    expect(r.ok && r.sets[0].weight).toBe(142.5)
  })
})

describe("an accessory's weight as text (#84)", () => {
  const row = sets(2, { targetReps: 10 })
  const same = (weight: string): RowFields => ({ mode: 'same', weight, weights: [], reps: '10', rpe: '8' })
  const each = (weights: string[]): RowFields => ({ mode: 'each', weight: '', weights, reps: '10', rpe: '8' })
  const weights = (fields: RowFields, allowText = true) => {
    const r = parseRowForm(fields, row, true, allowText)
    return r.ok ? r.sets.map((s) => [s.weight, s.weightText]) : r.error
  }

  it('text is kept exactly as typed (trimmed), on every set', () => {
    expect(weights(same(' 1 100 plate and 2 hundreds '))).toEqual([
      [null, '1 100 plate and 2 hundreds'],
      [null, '1 100 plate and 2 hundreds'],
    ])
  })

  it('a number is still a number', () => {
    expect(weights(same('40'))).toEqual([
      [40, null],
      [40, null],
    ])
    expect(weights(same('42,5'))).toEqual([
      [42.5, null],
      [42.5, null],
    ])
    expect(weights(same('2500'))).toBe('Weight must be 0–2000 kg, in steps of 0.5.') // a number, so the number rules apply
  })

  it('per set, text in each box', () => {
    expect(weights(each(['stack 10', 'stack 12']))).toEqual([
      [null, 'stack 10'],
      [null, 'stack 12'],
    ])
    expect(weights(each(['40', 'stack 12']))).toEqual([
      [40, null],
      [null, 'stack 12'],
    ])
  })

  it('no "/", and at most 60 characters', () => {
    expect(weights(same('stack 10/12'))).toMatch(/can’t contain “\/”/)
    expect(weights(each(['stack 10', 'x'.repeat(61)]))).toBe('Set 2: Weight text must be at most 60 characters.')
    expect(weights(same('x'.repeat(60)))).not.toBeTypeOf('string')
  })

  it('main lifts still need a number', () => {
    expect(weights(same('stack 12'), false)).toBe('Weight must be 0–2000 kg, in steps of 0.5.')
  })

  it('the sheet opens with the text in the box, per set when they differ', () => {
    expect(initialRowFields(sets(2, { weightText: 'stack 12', completed: true }))).toMatchObject({ mode: 'same', weight: 'stack 12' })
    const row = [set({ weightText: 'stack 10', completed: true }), set({ weightText: 'stack 12', completed: true })]
    expect(initialRowFields(row)).toMatchObject({ mode: 'each', weights: ['stack 10', 'stack 12'] })
  })

  it('the card shows the text as typed, without "kg"', () => {
    expect(formatRowLogged(sets(2, { weightText: 'stack 12', reps: 5, rpe: 8, completed: true }))).toBe('stack 12 @ 8')
    expect(formatRowLogged([set({ weight: 40, reps: 5 }), set({ weightText: 'stack 12', reps: 5 })])).toBe('40/stack 12')
  })
})
