import { describe, expect, it } from 'vitest'
import {
  manualTransactionSchema,
  toManualTransactionInput,
} from './manual-transaction'

const valid = {
  kind: 'expense' as const,
  date: '2026-12-01',
  description: ' Feira ',
  amount: '12,50',
  category: '',
}

function messages(input: Record<string, unknown>) {
  const result = manualTransactionSchema.safeParse(input)
  if (result.success) return []
  return result.error.issues.map((issue) => issue.message)
}

describe('manualTransactionSchema', () => {
  it('accepts a valid form', () => {
    expect(manualTransactionSchema.safeParse(valid).success).toBe(true)
  })

  it('requires the date', () => {
    expect(messages({ ...valid, date: '' })).toEqual(['Informe a data'])
  })

  it.each(['10/12/2026', '2026-02-31'])('rejects the date "%s"', (date) => {
    expect(messages({ ...valid, date })).toEqual(['Informe uma data válida'])
  })

  it('requires a description after trimming', () => {
    expect(messages({ ...valid, description: '   ' })).toEqual([
      'Descrição obrigatória',
    ])
  })

  it.each(['', 'abc', '0', '0,00', '-5'])('rejects amount "%s"', (amount) => {
    expect(messages({ ...valid, amount })).toEqual(['Informe um valor válido'])
  })
})

describe('toManualTransactionInput', () => {
  it('turns an expense into a negative amount and trims the description', () => {
    expect(toManualTransactionInput(valid)).toEqual({
      date: '2026-12-01',
      description: 'Feira',
      amountCents: -1250,
      category: undefined,
    })
  })

  it('keeps an income positive and sends the category', () => {
    expect(
      toManualTransactionInput({
        ...valid,
        kind: 'income',
        amount: '1.000',
        category: 'Salário',
      }),
    ).toMatchObject({ amountCents: 100000, category: 'Salário' })
  })

  it('returns null for an invalid amount', () => {
    expect(toManualTransactionInput({ ...valid, amount: 'x' })).toBeNull()
  })
})
