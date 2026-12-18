import { describe, expect, it } from 'vitest'
import type { ProgramPreview } from './importApi'
import { problemsToCheck } from './problems'

describe('problemsToCheck (#84)', () => {
  const preview = {
    exercises: [
      { name: 'Machine Press', category: 'accessory', matched: 'press', saved: false },
      { name: 'Comp Bench', category: 'bench', matched: 'bench', saved: false },
    ],
    problems: [
      { cell: 'C5', where: 'Week 1', message: '"200 last set"', textWeightFor: 'machine press' },
      { cell: 'C7', where: 'Week 1', message: '"2 plates"', textWeightFor: 'Comp Bench' },
      { cell: 'D7', where: 'Week 1', message: 'an RPE' },
    ],
  } as unknown as ProgramPreview
  const cells = (categories: Parameters<typeof problemsToCheck>[1]) => problemsToCheck(preview, categories).map((p) => p.cell)

  it("an accessory's text weight isn't a problem; a main lift's is, and so is anything else", () => {
    expect(cells({ 'Machine Press': 'accessory', 'Comp Bench': 'bench' })).toEqual(['C7', 'D7'])
  })

  it('follows the category as chosen on the preview', () => {
    expect(cells({ 'Machine Press': 'bench', 'Comp Bench': 'accessory' })).toEqual(['C5', 'D7'])
    expect(cells({ 'Machine Press': null, 'Comp Bench': 'bench' })).toEqual(['C5', 'C7', 'D7'])
  })
})
