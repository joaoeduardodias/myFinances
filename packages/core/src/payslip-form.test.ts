import { describe, expect, it } from 'vitest'

import {
  PAYSLIP_LINE_KINDS,
  payslipLinesFormSchema,
  payslipLinesToInput,
  payslipToFormValues,
} from './payslip-form'

const valid = {
  gross: '5000,00',
  net: '4000,00',
  lines: [
    {
      kind: 'EARNING' as const,
      description: 'Salário',
      reference: '30',
      amount: '5000,00',
    },
  ],
}

function messages(values: unknown) {
  const result = payslipLinesFormSchema.safeParse(values)
  return result.success ? [] : result.error.issues.map((i) => i.message)
}

describe('payslipLinesFormSchema', () => {
  it('accepts a valid form', () => {
    expect(messages(valid)).toEqual([])
  })

  it('requires the net amount', () => {
    expect(messages({ ...valid, net: '' })).toEqual(['Informe o líquido'])
  })

  it('allows an empty gross but rejects an invalid one', () => {
    expect(messages({ ...valid, gross: '' })).toEqual([])
    expect(messages({ ...valid, gross: 'abc' })).toEqual([
      'Informe um bruto válido',
    ])
  })

  it('validates line description and amount', () => {
    const lines = [{ ...valid.lines[0], description: ' ', amount: '0' }]
    expect(messages({ ...valid, lines })).toEqual([
      'Descrição obrigatória',
      'Informe um valor válido',
    ])
  })
})

describe('payslipToFormValues', () => {
  it('formats amounts and fills a missing reference with empty text', () => {
    const values = payslipToFormValues({
      payslip: { grossCents: 500000, netCents: null },
      lines: [
        {
          id: 'l1',
          kind: 'DEDUCTION',
          description: 'INSS',
          reference: null,
          amountCents: 12345,
          position: 0,
        },
      ],
    })
    expect(values).toEqual({
      gross: '5000,00',
      net: '',
      lines: [
        {
          kind: 'DEDUCTION',
          description: 'INSS',
          reference: '',
          amount: '123,45',
        },
      ],
    })
  })
})

describe('payslipLinesToInput', () => {
  it('maps the form to cents and trims text', () => {
    expect(
      payslipLinesToInput({
        ...valid,
        lines: [
          { ...valid.lines[0], description: ' Salário ', reference: ' ' },
        ],
      }),
    ).toEqual({
      grossCents: 500000,
      netCents: 400000,
      lines: [
        {
          kind: 'EARNING',
          description: 'Salário',
          reference: null,
          amountCents: 500000,
        },
      ],
    })
  })

  it('omits the gross when it is empty', () => {
    expect(payslipLinesToInput({ ...valid, gross: '  ' })).not.toHaveProperty(
      'grossCents',
    )
  })
})

describe('PAYSLIP_LINE_KINDS', () => {
  it('lists earnings and deductions', () => {
    expect(PAYSLIP_LINE_KINDS.map((k) => k.title)).toEqual([
      'Proventos',
      'Descontos',
    ])
  })
})
