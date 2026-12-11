import { describe, expect, it } from 'vitest'

import { isRevolvingCredit, parsePluggyInvestment, parsePluggyLoan } from './holdings'

const cdb = {
  id: 'inv-1',
  name: 'CDB Banco X',
  type: 'FIXED_INCOME',
  subtype: 'CDB',
  issuer: 'BANCO X S.A.',
  balance: 1234.56,
  amountOriginal: 1000,
  rate: 100,
  rateType: 'CDI',
  dueDate: '2028-12-03T00:00:00.000Z',
  status: 'ACTIVE',
}

const loan = {
  id: 'loan-1',
  productName: 'PCVA CONSTRUCAO INDIVIDUAL',
  type: 'FINANCIAMENTO_HABITACIONAL_EXCETO_SFH',
  contractDate: '2021-09-10T00:00:00.000Z',
  dueDate: '2051-12-08T00:00:00.000Z',
  contractAmount: 150000,
  CET: 0.0525,
  installmentPeriodicity: 'MONTHLY',
  amortizationScheduled: 'PRICE',
  nextInstallmentAmount: 0,
  installments: {
    contractRemainingNumber: 300,
    typeContractRemaining: 'MONTH',
    totalNumberOfInstallments: 360,
    typeNumberOfInstallments: 'MONTH',
    paidInstallments: 60,
    pastDueInstallments: 0,
  },
  payments: { contractOutstandingBalance: 140000.5 },
}

describe('parsePluggyInvestment', () => {
  it('maps the fields the app shows, in cents and civil dates', () => {
    expect(parsePluggyInvestment(cdb)).toEqual({
      pluggyInvestmentId: 'inv-1',
      name: 'CDB Banco X',
      type: 'FIXED_INCOME',
      subtype: 'CDB',
      issuer: 'BANCO X S.A.',
      balanceCents: 123456,
      investedCents: 100000,
      rate: 100,
      rateType: 'CDI',
      dueDate: '2028-12-03',
      active: true,
    })
  })

  it('marks a fully withdrawn investment as inactive', () => {
    expect(parsePluggyInvestment({ ...cdb, status: 'TOTAL_WITHDRAWAL' })?.active).toBe(false)
  })

  it('treats a missing status as active and missing optional fields as null', () => {
    const { status: _s, issuer: _i, amountOriginal: _a, rate: _r, rateType: _t, dueDate: _d, subtype: _st, ...bare } = cdb
    expect(parsePluggyInvestment(bare)).toMatchObject({
      active: true,
      issuer: null,
      investedCents: null,
      rate: null,
      rateType: null,
      dueDate: null,
      subtype: null,
    })
  })

  it('rejects an investment without a numeric balance', () => {
    expect(parsePluggyInvestment({ ...cdb, balance: null })).toBeNull()
    expect(parsePluggyInvestment('nope')).toBeNull()
  })
})

describe('parsePluggyLoan', () => {
  it('maps balance, CET, periodicity and month counts', () => {
    expect(parsePluggyLoan(loan)).toEqual({
      pluggyLoanId: 'loan-1',
      productName: 'PCVA CONSTRUCAO INDIVIDUAL',
      type: 'FINANCIAMENTO_HABITACIONAL_EXCETO_SFH',
      contractDate: '2021-09-10',
      endsOn: '2051-12-08',
      contractAmountCents: 15000000,
      outstandingBalanceCents: 14000050,
      annualRate: 0.0525,
      periodicity: 'MONTHLY',
      amortization: 'PRICE',
      nextInstallmentCents: null,
      remainingMonths: 300,
      totalMonths: 360,
      overdueInstallments: 0,
    })
  })

  it('keeps a positive next installment', () => {
    expect(parsePluggyLoan({ ...loan, nextInstallmentAmount: 980.4 })?.nextInstallmentCents).toBe(98040)
  })

  it('drops counts that are not in months', () => {
    const parsed = parsePluggyLoan({
      ...loan,
      installments: { ...loan.installments, contractRemainingNumber: 55, totalNumberOfInstallments: 6, typeNumberOfInstallments: 'YEAR' },
    })
    expect(parsed).toMatchObject({ remainingMonths: 55, totalMonths: null })
    const days = parsePluggyLoan({ ...loan, installments: { ...loan.installments, typeContractRemaining: 'DAY' } })
    expect(days).toMatchObject({ remainingMonths: null, totalMonths: 360 })
  })

  it('accepts a contract without installments or CET', () => {
    const { installments: _i, CET: _c, ...bare } = loan
    expect(parsePluggyLoan(bare)).toMatchObject({ annualRate: null, remainingMonths: null, totalMonths: null, overdueInstallments: null })
  })

  it('rejects a contract without an outstanding balance', () => {
    expect(parsePluggyLoan({ ...loan, payments: { contractOutstandingBalance: null } })).toBeNull()
    expect(parsePluggyLoan({ ...loan, payments: null })).toBeNull()
    expect(parsePluggyLoan(null)).toBeNull()
  })
})

describe('isRevolvingCredit', () => {
  it('flags overdraft limits, whose balance is the limit and not what was used', () => {
    expect(isRevolvingCredit('CHEQUE_ESPECIAL')).toBe(true)
    expect(isRevolvingCredit('CONTA_GARANTIDA')).toBe(true)
    expect(isRevolvingCredit('CREDITO_PESSOAL_SEM_CONSIGNACAO')).toBe(false)
  })
})
