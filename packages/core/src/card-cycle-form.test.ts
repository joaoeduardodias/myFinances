import { describe, expect, it } from 'vitest'

import { cardCycleFormSchema, cardCycleToInput } from './card-cycle-form'

function firstMessage(closingDay: string, dueDay: string) {
  const result = cardCycleFormSchema.safeParse({ closingDay, dueDay })
  return result.success ? null : result.error.issues[0]?.message
}

describe('cardCycleFormSchema', () => {
  it('accepts days from 1 to 31', () => {
    expect(
      cardCycleFormSchema.safeParse({ closingDay: '1', dueDay: '31' }).success,
    ).toBe(true)
  })

  it.each(['0', '32', '', 'x', '1.5'])('rejects closing day %j', (value) => {
    expect(firstMessage(value, '10')).toBe(
      'Fechamento: informe um dia de 1 a 31',
    )
  })

  it('rejects an invalid due day with its own message', () => {
    expect(firstMessage('5', '0')).toBe('Vencimento: informe um dia de 1 a 31')
  })

  it('converts the typed days to numbers', () => {
    expect(cardCycleToInput({ closingDay: ' 5', dueDay: '12' })).toEqual({
      closingDay: 5,
      dueDay: 12,
    })
  })
})
