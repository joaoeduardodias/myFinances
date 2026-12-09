import { describe, expect, it } from 'vitest'

import { parseSearchAmount } from './search-amount'

describe('parseSearchAmount', () => {
  it.each([
    ['42,50', 4250],
    ['42.5', 4250],
    ['R$ 42', 4200],
    ['R$42', 4200],
    ['1.234,56', 123456],
    ['1.234', 123400],
    ['21474836,47', 2_147_483_647],
  ])('reads %s as %i cents', (input, cents) => {
    expect(parseSearchAmount(input)).toBe(cents)
  })

  it.each(['0', 'abc', ',', '-42', '', '99999999999', '21474836,48'])('returns null for %j', (input) => {
    expect(parseSearchAmount(input)).toBeNull()
  })
})
