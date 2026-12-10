import { describe, expect, it } from 'vitest'

import { purchaseFormSchema, toSimulationInput } from './purchase-form'

const valid = {
  description: 'TV',
  total: '3.200,00',
  installments: '10',
  paymentMethod: 'CARD' as const,
  firstDueDate: '',
}

function messages(values: object) {
  const result = purchaseFormSchema.safeParse({ ...valid, ...values })
  return result.success
    ? []
    : result.error.issues.map(
        (issue) => `${issue.path.join('.')}: ${issue.message}`,
      )
}

describe('purchaseFormSchema', () => {
  it('accepts a valid card purchase', () => {
    expect(messages({})).toEqual([])
  })

  it.each([
    [{ description: '  ' }, 'description: Informe o que vai comprar.'],
    [{ total: '0' }, 'total: Informe um valor maior que zero.'],
    [{ total: 'abc' }, 'total: Informe um valor maior que zero.'],
    [{ installments: '0' }, 'installments: Informe de 1 a 600 parcelas.'],
    [{ installments: '601' }, 'installments: Informe de 1 a 600 parcelas.'],
    [{ installments: '2,5' }, 'installments: Informe de 1 a 600 parcelas.'],
    [
      { paymentMethod: 'CASH', installments: '2' },
      'installments: À vista é em 1 parcela.',
    ],
    [
      { paymentMethod: 'BOOKLET' },
      'firstDueDate: Informe a data do primeiro vencimento.',
    ],
    [
      { paymentMethod: 'BOOKLET', firstDueDate: '2027-02-30' },
      'firstDueDate: Data inválida.',
    ],
  ])('rejects %o', (values, message) => {
    expect(messages(values)).toContain(message)
  })
})

describe('toSimulationInput', () => {
  it('converts reais to cents and drops the date outside booklet', () => {
    expect(toSimulationInput({ ...valid, firstDueDate: '2027-01-05' })).toEqual(
      {
        description: 'TV',
        totalCents: 320_000,
        installments: 10,
        paymentMethod: 'CARD',
      },
    )
  })

  it('keeps the first due date for booklet', () => {
    expect(
      toSimulationInput({
        ...valid,
        paymentMethod: 'BOOKLET',
        firstDueDate: '2027-01-05',
      }),
    ).toMatchObject({
      paymentMethod: 'BOOKLET',
      firstDueDate: '2027-01-05',
    })
  })

  it('cash is always one installment', () => {
    expect(
      toSimulationInput({ ...valid, paymentMethod: 'CASH', installments: '' })
        .installments,
    ).toBe(1)
  })
})
