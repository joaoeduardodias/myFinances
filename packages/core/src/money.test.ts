import { describe, expect, it } from 'vitest'

import { centsToInput, parseReaisToCents } from './money'

describe('parseReaisToCents', () => {
  it.each([
    ['20', 2000],
    ['20,50', 2050],
    ['20,5', 2050],
    ['1.234,56', 123456],
    ['0,99', 99],
    ['R$ 10,00', 1000],
    ['1.005,10', 100510],
  ])('converts %s', (input, cents) => {
    expect(parseReaisToCents(input)).toBe(cents)
  })

  it.each(['', 'abc', '0', '0,00', '1,234', '1,2,3', '-5', '1.5'])(
    'rejects %s',
    (input) => {
      expect(parseReaisToCents(input)).toBeNull()
    },
  )
})

describe('centsToInput', () => {
  it('formats cents with a comma and no thousands separator', () => {
    expect(centsToInput(123456)).toBe('1234,56')
    expect(centsToInput(5)).toBe('0,05')
    expect(centsToInput(160000)).toBe('1600,00')
  })

  it('returns an empty string for null', () => {
    expect(centsToInput(null)).toBe('')
  })

  it('uses the absolute value of negative cents', () => {
    expect(centsToInput(-12345)).toBe('123,45')
  })

  it('round-trips through parseReaisToCents', () => {
    expect(parseReaisToCents(centsToInput(987654))).toBe(987654)
  })
})
