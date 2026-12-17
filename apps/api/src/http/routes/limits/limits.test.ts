import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LIMIT_CATEGORIES } from '@/lib/finance/category-limits'
import { todayIso } from '@/lib/today'
import {
  authHeaders,
  buildTestApp,
  makePrismaMock,
  resetPrismaMocks,
  signToken,
  uuid,
} from '@/test/helpers'

const prismaMock = makePrismaMock()

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

const { getCategoryLimits } = await import('./get-category-limits')
const { updateCategoryLimit } = await import('./update-category-limit')
const { declineCategoryLimit } = await import('./decline-category-limit')

const userA = uuid('user-a')
const month = todayIso().slice(0, 7)

async function call(
  plugin: Parameters<typeof buildTestApp>[0],
  opts: { method: 'GET' | 'PUT' | 'DELETE'; url: string; body?: unknown },
) {
  const app = await buildTestApp(plugin)
  const token = await signToken(app, { sub: userA })
  return app.inject({
    method: opts.method,
    url: opts.url,
    headers: authHeaders(token),
    ...(opts.body ? { payload: opts.body as object } : {}),
  })
}

function monthsAgo(n: number) {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 - n, 10))
}

function spend(monthsBack: number, category: string, cents: number) {
  return {
    id: `${category}-${monthsBack}`,
    date: monthsAgo(monthsBack),
    description: 'Compra',
    amountCents: -cents,
    category,
    necessity: null,
    categoryLocked: false,
    isTransfer: false,
    account: { type: 'BANK', name: 'Conta' },
  }
}

beforeEach(() => {
  resetPrismaMocks(prismaMock)
  prismaMock.categoryNecessity.findMany.mockResolvedValue([])
  prismaMock.loan.findMany.mockResolvedValue([])
  prismaMock.recurrence.findMany.mockResolvedValue([])
  prismaMock.account.findMany.mockResolvedValue([])
  prismaMock.investment.findMany.mockResolvedValue([])
  prismaMock.userProfile.findUnique.mockResolvedValue(null)
  prismaMock.dependent.count.mockResolvedValue(0)
})

describe('GET /category-limits', () => {
  function seed(rows: unknown[]) {
    prismaMock.transaction.findMany.mockResolvedValue(
      [1, 2, 3, 4, 5, 6].flatMap((n) => [spend(n, 'Mercado', 50_000), spend(n, 'Delivery', 20_000)]),
    )
    prismaMock.transaction.findFirst.mockResolvedValue({ date: monthsAgo(7) })
    prismaMock.categoryLimit.findMany.mockResolvedValue(rows)
  }

  it('lista as categorias de limite, na ordem, com proposta para as novas', async () => {
    seed([])
    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.month).toBe(month)
    expect(body.limits.map((l: { category: string }) => l.category)).toEqual(LIMIT_CATEGORIES)
    expect(body.limits).toHaveLength(LIMIT_CATEGORIES.length)
    expect(prismaMock.categoryLimit.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: userA } }),
    )
    expect(body.limits.find((l: { category: string }) => l.category === 'Mercado')).toEqual({
      category: 'Mercado',
      status: 'NEW',
      limitCents: null,
      proposedCents: 50_000,
      spentCents: 0,
    })
  })

  it('ACTIVE já revisto no mês não propõe nada e traz o gasto do mês', async () => {
    seed([{ category: 'Mercado', status: 'ACTIVE', limitCents: 10_000, reviewedMonth: month }])
    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })
    const mercado = res.json().limits.find((l: { category: string }) => l.category === 'Mercado')
    expect(mercado).toMatchObject({ status: 'ACTIVE', limitCents: 10_000, proposedCents: null })
  })

  it('ACTIVE que precisa de revisão propõe a mediana nova', async () => {
    seed([{ category: 'Mercado', status: 'ACTIVE', limitCents: 10_000, reviewedMonth: null }])
    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })
    const mercado = res.json().limits.find((l: { category: string }) => l.category === 'Mercado')
    expect(mercado).toMatchObject({ status: 'ACTIVE', limitCents: 10_000, proposedCents: 50_000 })
  })

  it('revisão só olha meses em que o limite já valia', async () => {
    seed([{ category: 'Mercado', status: 'ACTIVE', limitCents: 10_000, reviewedMonth: monthsAgo(1).toISOString().slice(0, 7) }])
    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })
    const mercado = res.json().limits.find((l: { category: string }) => l.category === 'Mercado')
    expect(mercado).toMatchObject({ status: 'ACTIVE', limitCents: 10_000, proposedCents: null })
  })

  it('gasto do mês nunca fica negativo', async () => {
    prismaMock.transaction.findMany.mockResolvedValue([
      { ...spend(0, 'Mercado', 5_000), amountCents: 5_000, id: 'estorno' },
    ])
    prismaMock.transaction.findFirst.mockResolvedValue({ date: monthsAgo(1) })
    prismaMock.categoryLimit.findMany.mockResolvedValue([])
    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })
    const mercado = res.json().limits.find((l: { category: string }) => l.category === 'Mercado')
    expect(mercado.spentCents).toBe(0)
  })

  it('DECLINED não tem limite nem proposta', async () => {
    seed([{ category: 'Mercado', status: 'DECLINED', limitCents: null, reviewedMonth: null }])
    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })
    const mercado = res.json().limits.find((l: { category: string }) => l.category === 'Mercado')
    expect(mercado).toMatchObject({ status: 'DECLINED', limitCents: null, proposedCents: null })
  })
})

describe('GET /category-limits planning summary', () => {
  function recurrenceRow(fields: Record<string, unknown>) {
    return {
      id: 'rec',
      accountId: null,
      description: 'Recorrente',
      descriptionKey: 'recorrente',
      direction: 'OUT',
      expectedAmountCents: 0,
      dayRule: 'DAY_OF_MONTH',
      dayValue: 10,
      nonBusinessDayPolicy: 'KEEP',
      kind: 'MONTHLY',
      status: 'CONFIRMED',
      remainingInstallments: null,
      remainingAsOf: null,
      startsOn: null,
      payrollDeduction: false,
      payrollSourceId: null,
      transactions: [],
      payrollLinks: [],
      account: null,
      ...fields,
    }
  }

  it('sends the planned income, the installments out of payroll and the day of the month', async () => {
    const salary = recurrenceRow({ id: 'salary', direction: 'IN', description: 'Salário', descriptionKey: 'salario', expectedAmountCents: 500_000, dayValue: 5 })
    const car = recurrenceRow({ id: 'car', kind: 'LOAN', description: 'Carro', expectedAmountCents: 150_000, remainingInstallments: 10 })
    const payroll = recurrenceRow({ id: 'payroll', kind: 'LOAN', description: 'Consignado', expectedAmountCents: 90_000, remainingInstallments: 10, payrollDeduction: true })
    prismaMock.transaction.findMany.mockResolvedValue([])
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    prismaMock.categoryLimit.findMany.mockResolvedValue([])
    prismaMock.recurrence.findMany.mockImplementation(async (args: { where: { kind?: string; direction?: string } }) => {
      if (args.where.kind === 'LOAN') return [car, payroll]
      if (args.where.direction === 'IN') return [salary]
      return []
    })

    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })

    expect(res.statusCode).toBe(200)
    const [year, monthNumber] = month.split('-').map(Number)
    expect(res.json()).toMatchObject({
      plannedIncomeCents: 500_000,
      debtInstallmentsCents: 150_000,
      daysElapsed: Number(todayIso().slice(8, 10)),
      daysInMonth: new Date(Date.UTC(year, monthNumber, 0)).getUTCDate(),
    })
  })

  it('has no planned income without incoming recurrences', async () => {
    prismaMock.transaction.findMany.mockResolvedValue([])
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    prismaMock.categoryLimit.findMany.mockResolvedValue([])
    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })
    expect(res.json()).toMatchObject({ plannedIncomeCents: null, debtInstallmentsCents: 0 })
  })
})

describe('GET /category-limits reserve', () => {
  it('measures the reserve against the target from the profile', async () => {
    prismaMock.transaction.findMany.mockResolvedValue([1, 2, 3, 4, 5, 6].map((n) => spend(n, 'Mercado', 50_000)))
    prismaMock.transaction.findFirst.mockResolvedValue({ date: monthsAgo(7) })
    prismaMock.categoryLimit.findMany.mockResolvedValue([])
    prismaMock.account.findMany.mockResolvedValue([{ balanceCents: 100_000 }])
    prismaMock.userProfile.findUnique.mockResolvedValue({ incomeType: 'CLT', incomeVaries: null })
    prismaMock.dependent.count.mockResolvedValue(2)

    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })

    expect(res.json().reserve).toEqual({
      savedCents: 100_000,
      targetMonths: 8,
      targetCents: 400_000,
      missingCents: 300_000,
    })
  })

  it('has no reserve target without essential spending', async () => {
    prismaMock.transaction.findMany.mockResolvedValue([])
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    prismaMock.categoryLimit.findMany.mockResolvedValue([])

    const res = await call(getCategoryLimits, { method: 'GET', url: '/category-limits' })

    expect(res.json().reserve).toEqual({ savedCents: 0, targetMonths: 6, targetCents: null, missingCents: null })
  })
})

describe('PUT /category-limits/:category', () => {
  it('grava ACTIVE com o mês atual revisto', async () => {
    const res = await call(updateCategoryLimit, {
      method: 'PUT',
      url: '/category-limits/Mercado',
      body: { limitCents: 80_000 },
    })
    expect(res.statusCode).toBe(204)
    expect(prismaMock.categoryLimit.upsert).toHaveBeenCalledWith({
      where: { userId_category: { userId: userA, category: 'Mercado' } },
      create: { userId: userA, category: 'Mercado', status: 'ACTIVE', limitCents: 80_000, reviewedMonth: month },
      update: { status: 'ACTIVE', limitCents: 80_000, reviewedMonth: month },
    })
  })

  it('recusa limite zero', async () => {
    const res = await call(updateCategoryLimit, {
      method: 'PUT',
      url: '/category-limits/Mercado',
      body: { limitCents: 0 },
    })
    expect(res.statusCode).toBe(400)
    expect(prismaMock.categoryLimit.upsert).not.toHaveBeenCalled()
  })

  it('recusa categoria sem limite', async () => {
    for (const name of ['Salário', 'Outros', 'Inexistente']) {
      const res = await call(updateCategoryLimit, {
        method: 'PUT',
        url: `/category-limits/${encodeURIComponent(name)}`,
        body: { limitCents: 1000 },
      })
      expect(res.statusCode).toBe(400)
    }
    expect(prismaMock.categoryLimit.upsert).not.toHaveBeenCalled()
  })
})

describe('DELETE /category-limits/:category', () => {
  it('grava DECLINED sem limite', async () => {
    const res = await call(declineCategoryLimit, { method: 'DELETE', url: '/category-limits/Mercado' })
    expect(res.statusCode).toBe(204)
    expect(prismaMock.categoryLimit.upsert).toHaveBeenCalledWith({
      where: { userId_category: { userId: userA, category: 'Mercado' } },
      create: { userId: userA, category: 'Mercado', status: 'DECLINED', limitCents: null },
      update: { status: 'DECLINED', limitCents: null },
    })
  })

  it('recusa categoria sem limite', async () => {
    for (const name of ['Salário', 'Outros', 'Inexistente']) {
      const res = await call(declineCategoryLimit, {
        method: 'DELETE',
        url: `/category-limits/${encodeURIComponent(name)}`,
      })
      expect(res.statusCode).toBe(400)
    }
    expect(prismaMock.categoryLimit.upsert).not.toHaveBeenCalled()
  })
})
