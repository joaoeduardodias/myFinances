import { describe, expect, it } from 'vitest'
import { reviewTotal } from './review-total'

describe('reviewTotal', () => {
  it('sums the total of the three groups', () => {
    expect(
      reviewTotal({
        recurrences: { total: 1 },
        transfers: { total: 2 },
        uncategorized: { total: 3 },
      }),
    ).toBe(6)
  })

  it('is zero for an empty queue', () => {
    expect(
      reviewTotal({
        recurrences: { total: 0 },
        transfers: { total: 0 },
        uncategorized: { total: 0 },
      }),
    ).toBe(0)
  })
})
