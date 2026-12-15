import { describe, expect, it } from 'vitest'
import { restHint } from './format'

describe('restHint (#65)', () => {
  it('names the rest day, then the session Today opened on', () => {
    expect(restHint({ name: 'Monday', restBefore: [{ id: 1, name: 'Sunday' }] })).toBe('Next: Rest day (Sunday), then Monday')
  })

  it('lists several rest days in a row, in order', () => {
    expect(
      restHint({
        name: 'Wednesday (1st DL/3rd BP)',
        restBefore: [
          { id: 1, name: 'Monday' },
          { id: 2, name: 'Tuesday' },
        ],
      }),
    ).toBe('Next: Rest days (Monday, Tuesday), then Wednesday (1st DL/3rd BP)')
  })
})
