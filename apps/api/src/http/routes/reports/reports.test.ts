import { beforeEach, describe, expect, it, vi } from 'vitest'

import { todayIso } from '@/lib/today'
import { authHeaders, buildTestApp, makePrismaMock, resetPrismaMocks, signToken, uuid } from '@/test/helpers'

const prismaMock = makePrismaMock()

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

const { getMonthReport } = await import('./get-month-report')
const { analysisMonths } = await import('@/services/load-analysis')

const userA = uuid('user-a')
const today = todayIso()
const month = today.slice(0, 7)
const windowMonths = analysisMonths(today)

async function get(url: string) {
  const app = await buildTestApp(getMonthReport)
  const token = await signToken(app, { sub: userA })
  return app.inject({ method: 'GET', url, headers: authHeaders(token) })
}

function tx(date: string, amountCents: number, category: string | null) {
  return {
    id: `${date}-${category}-${amountCents}`,
    date: new Date(`${date}T00:00:00Z`),
    description: 'Lançamento',
    amountCents,
    category,
    necessity: null,
    categoryLocked: false,
    isTransfer: false,
    account: { type: 'BANK', name: 'Conta' },
  }
}

beforeEach(() => {
  resetPrismaMocks(prismaMock)
  prismaMock.transaction.findMany.mockResolvedValue([
    tx(`${month}-01`, 1_000_000, 'Salário'),
    tx(`${month}-01`, -400_000, 'Mercado'),
  ])
  prismaMock.transaction.findFirst.mockResolvedValue({ date: new Date(`${windowMonths[0]}-01T00:00:00Z`) })
  prismaMock.categoryNecessity.findMany.mockResolvedValue([])
  prismaMock.categoryLimit.findMany.mockResolvedValue([])
  prismaMock.loan.findMany.mockResolvedValue([])
  prismaMock.recurrence.findMany.mockResolvedValue([])
  prismaMock.account.findMany.mockResolvedValue([])
  prismaMock.investment.findMany.mockResolvedValue([])
  prismaMock.userProfile.findUnique.mockResolvedValue(null)
  prismaMock.dependent.count.mockResolvedValue(0)
})

describe('GET /reports/month', () => {
  it('measures the reserve against 6 months without a profile', async () => {
    const res = await get('/reports/month')
    expect(res.json().reserveTargetMonths).toBe(6)
  })

  it('measures the reserve against the target from the profile', async () => {
    prismaMock.userProfile.findUnique.mockResolvedValue({ incomeType: 'SELF_EMPLOYED', incomeVaries: null })
    prismaMock.dependent.count.mockResolvedValue(1)
    const res = await get('/reports/month')
    expect(res.json().reserveTargetMonths).toBe(12)
    expect(prismaMock.userProfile.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: userA } }),
    )
    expect(prismaMock.dependent.count).toHaveBeenCalledWith({ where: { userId: userA } })
  })

  it('rejects an invalid month', async () => {
    const res = await get('/reports/month?month=2026-13')
    expect(res.statusCode).toBe(400)
  })

  it('rejects a month outside the 12-month window', async () => {
    const [year] = month.split('-').map(Number)
    const res = await get(`/reports/month?month=${year - 2}-01`)
    expect(res.statusCode).toBe(400)
    expect(res.json().message).toBe('Mês fora dos últimos 12 meses.')
  })

  it('defaults to the current month, marked as partial', async () => {
    const res = await get('/reports/month')
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.month).toBe(month)
    expect(body.partial).toBe(true)
    expect(body.previousMonth).toBe(windowMonths[10])
    expect(body.split).toEqual({
      incomeCents: 1_000_000,
      needsCents: 400_000,
      wantsCents: 0,
      futureCents: 600_000,
      unclassifiedCents: 0,
    })
    expect(body.categories).toEqual([{ category: 'Mercado', group: 'essential', totalCents: 400_000, previousCents: 0 }])
    const surplus = body.score.parts.find((p: { key: string }) => p.key === 'SURPLUS')
    expect(surplus).toMatchObject({ points: 25, missing: null })
  })

  it('has no previous month for the first month of the window', async () => {
    const res = await get(`/reports/month?month=${windowMonths[0]}`)
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ month: windowMonths[0], previousMonth: null, partial: false })
    expect(res.json().split.incomeCents).toBe(0)
  })

  it('uses active limits, cash balances and investments of today', async () => {
    prismaMock.categoryLimit.findMany.mockResolvedValue([
      { category: 'Mercado', status: 'ACTIVE', limitCents: 300_000 },
      { category: 'Delivery', status: 'DECLINED', limitCents: null },
    ])
    prismaMock.account.findMany.mockResolvedValue([{ balanceCents: 100_000 }, { balanceCents: 50_000 }])
    prismaMock.investment.findMany.mockResolvedValue([{ balanceCents: 250_000 }])

    const body = (await get('/reports/month')).json()
    const part = (key: string) => body.score.parts.find((p: { key: string }) => p.key === key)
    expect(part('LIMITS')).toMatchObject({ ratio: 0, points: 0 })
    expect(prismaMock.account.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: userA, type: { in: ['BANK', 'WALLET'] } } }),
    )
    // No closed month with essential spending: the reserve has nothing to compare to.
    expect(part('RESERVE')).toMatchObject({ points: null, missing: 'NO_ESSENTIAL' })
  })
})
