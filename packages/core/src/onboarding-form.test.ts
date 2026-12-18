import { describe, expect, it } from 'vitest'

import { parseIncomeInput } from './onboarding-form'

const INVALID = 'Informe um valor válido, como 4.500,00.'
const TOO_HIGH = 'Informe um valor até R$ 1.000.000,00.'

describe('parseIncomeInput', () => {
  it.each<[string, number | null, string | null]>([
    ['', null, null],
    ['   ', null, null],
    ['4.500,00', 450000, null],
    ['R$ 10.350', 1035000, null],
    ['1.000.000,00', 100000000, null],
    ['abc', null, INVALID],
    ['0', null, INVALID],
    ['1.000.000,01', null, TOO_HIGH],
  ])('parseIncomeInput(%j)', (text, cents, error) => {
    expect(parseIncomeInput(text)).toEqual({ cents, error })
  })
})
