import { describe, expect, it } from 'vitest'
import type { ProgramPreview } from './importApi'
import { problemsToCheck } from './problems'

describe('problemsToCheck (#84)', () => {
  const preview = {
    exercises: [
      { name: 'Machine Press', category: 'accessory', matched: 'press', saved: false },
      { name: 'Comp Bench', category: 'bench', matched: 'bench', saved: false },
      { name: 'Comp Variation', category: null, matched: 'comp', saved: false }, // no guess: imported as an accessory (#97)
    ],
    problems: [
      { cell: 'C5', where: 'Week 1', message: '"200 last set"', textWeightFor: 'machine press' },
      { cell: 'C7', where: 'Week 1', message: '"2 plates"', textWeightFor: 'Comp Bench' },
      { cell: 'C9', where: 'Week 1', message: '"band"', textWeightFor: 'Comp Variation' },
      { cell: 'D7', where: 'Week 1', message: 'an RPE' },
    ],
  } as unknown as ProgramPreview

  it("an accessory's text weight isn't a problem; a main lift's is, and so is anything else", () => {
    expect(problemsToCheck(preview).map((p) => p.cell)).toEqual(['C7', 'D7'])
  })
})
