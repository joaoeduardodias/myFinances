import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { toDbDate } from '@/lib/db-date'
import { addDays } from '@/lib/finance/business-days'
import { prisma } from '@/lib/prisma'
import { todayIso } from '@/lib/today'
import { authHeaders, buildTestApp, signToken } from '@/test/helpers'

import { getDebts } from './get-debts'
import { getInvestments } from './get-investments'

const EMAIL = 'owner@holdings.integration.test'
const TODAY = todayIso()

function monthsFrom(today: string, months: number): string {
  const index = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + months
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

describe('investments and debts routes (real Postgres)', () => {
  let app: FastifyInstance
  let headers: Record<string, string>
  let userId: string
  let connectionId: string
  let bankId: string

  const get = (url: string) => app.inject({ method: 'GET', url, headers })

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    const user = await prisma.user.create({ data: { name: 'Dono', email: EMAIL, passwordHash: 'x' } })
    userId = user.id
    const connection = await prisma.connection.create({
      data: { userId, pluggyItemId: `item-holdings-${Date.now()}`, connectorName: 'MeuPluggy', status: 'UPDATED', institutionCode: '260' },
    })
    connectionId = connection.id
    const bank = await prisma.account.create({ data: { userId, type: 'BANK', name: 'Conta', balanceCents: 0 } })
    bankId = bank.id
    app = await buildTestApp(getInvestments, getDebts)
    headers = authHeaders(await signToken(app, { sub: userId }))
  })

  beforeEach(async () => {
    await prisma.investment.deleteMany({ where: { userId } })
    await prisma.loan.deleteMany({ where: { userId } })
    await prisma.recurrence.deleteMany({ where: { userId } })
  })

  afterAll(async () => {
    await app?.close()
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await prisma.$disconnect()
  })

  it('requires authentication', async () => {
    for (const url of ['/investments', '/debts']) {
      const res = await app.inject({ method: 'GET', url })
      expect(res.statusCode).toBe(401)
    }
  })

  it('lists investments by due date with the bank and the rate label', async () => {
    const base = { userId, connectionId, type: 'FIXED_INCOME', subtype: 'CDB', issuer: 'BANCO X' }
    await prisma.investment.createMany({
      data: [
        { ...base, pluggyInvestmentId: `inv-late-${Date.now()}`, name: 'CDB tarde', balanceCents: 200_00, investedCents: 150_00, rate: 100, rateType: 'CDI', dueDate: toDbDate('2028-12-03') },
        { ...base, pluggyInvestmentId: `inv-soon-${Date.now()}`, name: 'CDB cedo', balanceCents: 100_00, investedCents: null, rate: null, rateType: null, dueDate: toDbDate('2027-09-12') },
      ],
    })

    const res = await get('/investments')

    expect(res.statusCode).toBe(200)
    expect(res.json().investments).toEqual([
      expect.objectContaining({ name: 'CDB cedo', institution: 'Nubank', balanceCents: 100_00, investedCents: null, rateLabel: null, dueDate: '2027-09-12' }),
      expect.objectContaining({ name: 'CDB tarde', issuer: 'BANCO X', subtype: 'CDB', investedCents: 150_00, rateLabel: '100% do CDI', dueDate: '2028-12-03' }),
    ])
  })

  it('shows Pluggy contracts with the monthly payment and progress the rules allow', async () => {
    const base = { userId, connectionId, type: 'CREDITO_PESSOAL_SEM_CONSIGNACAO' }
    await prisma.loan.createMany({
      data: [
        {
          ...base,
          pluggyLoanId: `loan-house-${Date.now()}`,
          productName: 'Habitacional',
          type: 'FINANCIAMENTO_HABITACIONAL_EXCETO_SFH',
          outstandingBalanceCents: 10_000_000,
          annualRate: 0.12,
          periodicity: 'MONTHLY',
          amortization: 'PRICE',
          remainingMonths: 120,
          totalMonths: 360,
          overdueInstallments: 0,
          endsOn: toDbDate('2036-12-08'),
          contractDate: toDbDate('2016-12-10'),
        },
        {
          ...base,
          pluggyLoanId: `loan-yearly-${Date.now()}`,
          productName: 'Credito Pessoal',
          outstandingBalanceCents: 300_000,
          annualRate: 0.18,
          periodicity: 'WITHOUT_REGULAR_PERIODICITY',
          nextInstallmentCents: 120_000,
          endsOn: toDbDate('2029-08-01'),
        },
      ],
    })

    const res = await get('/debts')

    expect(res.statusCode).toBe(200)
    expect(res.json().debts).toEqual([
      {
        id: expect.any(String),
        source: 'PLUGGY',
        name: 'Habitacional',
        institution: 'Nubank',
        balanceCents: 10_000_000,
        balanceEstimated: false,
        annualRate: 0.12,
        monthlyPaymentCents: 139_947,
        paidInstallments: 240,
        totalInstallments: 360,
        remainingInstallments: 120,
        endsOn: '2036-12',
        contractedOn: '2016-12',
        overdueInstallments: 0,
        payrollDeduction: false,
      },
      expect.objectContaining({ name: 'Credito Pessoal', monthlyPaymentCents: null, paidInstallments: null, endsOn: '2029-08', overdueInstallments: null }),
    ])
  })

  it('adds manual loans with an estimated balance and leaves out paid-off and other recurrences', async () => {
    const recurrence = {
      userId,
      accountId: bankId,
      direction: 'OUT' as const,
      dayRule: 'DAY_OF_MONTH' as const,
      dayValue: 28,
      status: 'CONFIRMED' as const,
      remainingAsOf: toDbDate(addDays(TODAY, -1)),
    }
    await prisma.recurrence.createMany({
      data: [
        { ...recurrence, kind: 'LOAN', description: 'Financiamento Carro', descriptionKey: 'financiamento carro', expectedAmountCents: 154_600, remainingInstallments: 40 },
        { ...recurrence, kind: 'LOAN', description: 'Sem número', descriptionKey: 'sem numero', expectedAmountCents: 10_000, remainingInstallments: null },
        { ...recurrence, kind: 'LOAN', description: 'Quitado', descriptionKey: 'quitado', expectedAmountCents: 10_000, remainingInstallments: 0 },
        { ...recurrence, kind: 'LOAN', description: 'Marcado quitado', descriptionKey: 'marcado quitado', expectedAmountCents: 10_000, remainingInstallments: 5, status: 'PAID_OFF' },
        { ...recurrence, kind: 'LOAN', description: 'Sugerido', descriptionKey: 'sugerido', expectedAmountCents: 10_000, remainingInstallments: 5, status: 'SUGGESTED' },
        { ...recurrence, kind: 'MONTHLY', description: 'Internet', descriptionKey: 'internet', expectedAmountCents: 10_000 },
      ],
    })

    const res = await get('/debts')

    expect(res.statusCode).toBe(200)
    const debts = res.json().debts
    expect(debts.map((d: { name: string }) => d.name)).toEqual(['Financiamento Carro', 'Sem número'])
    expect(debts[0]).toEqual({
      id: expect.any(String),
      source: 'MANUAL',
      name: 'Financiamento Carro',
      institution: null,
      balanceCents: 40 * 154_600,
      balanceEstimated: true,
      annualRate: null,
      monthlyPaymentCents: 154_600,
      paidInstallments: null,
      totalInstallments: null,
      remainingInstallments: 40,
      // Nothing linked this month: this month's installment is the first of the 40.
      endsOn: monthsFrom(TODAY, 39),
      contractedOn: null,
      overdueInstallments: null,
      payrollDeduction: false,
    })
    expect(debts[1]).toMatchObject({ balanceCents: null, balanceEstimated: false, remainingInstallments: null, endsOn: null })
  })
})
