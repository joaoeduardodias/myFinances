import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authHeaders, buildTestApp, makePrismaMock, resetPrismaMocks, signToken, uuid } from '@/test/helpers'

const prismaMock = makePrismaMock()

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

const { getTransactionReview } = await import('./get-transaction-review')

const userA = uuid('user-a')

const txRow = (n: number) => ({
  id: uuid(`tx-${n}`),
  accountId: uuid('acc'),
  date: new Date('2026-10-05T00:00:00Z'),
  description: `PIX ${n}`,
  amountCents: -4500,
  category: null,
  categoryLocked: false,
  isTransfer: false,
  source: 'PLUGGY',
  account: { name: 'Nubank', type: 'BANK' },
  necessity: null,
  recurrenceId: null,
  installmentNumber: null,
  totalInstallments: null,
  descriptionLocked: false,
  transferPair: null,
})

const recurrenceRow = {
  id: uuid('rec'),
  accountId: uuid('acc'),
  kind: 'MONTHLY',
  description: 'NETFLIX.COM',
  descriptionKey: 'netflix com',
  direction: 'OUT',
  expectedAmountCents: 3990,
  dayRule: 'DAY_OF_MONTH',
  dayValue: 10,
  nonBusinessDayPolicy: 'ANTICIPATE',
  status: 'SUGGESTED',
  remainingInstallments: null,
  remainingAsOf: null,
  payrollDeduction: false,
  payrollSourceId: null,
  transactions: [],
  payrollLinks: [],
  account: { name: 'Nubank', type: 'CREDIT' },
}

async function getReview() {
  const app = await buildTestApp(getTransactionReview)
  const token = await signToken(app, { sub: userA })
  return app.inject({ method: 'GET', url: '/transactions/review', headers: authHeaders(token) })
}

beforeEach(() => {
  resetPrismaMocks(prismaMock)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-20T15:00:00Z'))
})

describe('GET /transactions/review', () => {
  it('returns the three groups with totals', async () => {
    prismaMock.recurrence.findMany.mockResolvedValue([recurrenceRow])
    prismaMock.recurrence.count.mockResolvedValue(1)
    prismaMock.transaction.findMany
      .mockResolvedValueOnce([txRow(1)])
      .mockResolvedValueOnce([txRow(2), txRow(3)])
    prismaMock.transaction.count.mockResolvedValueOnce(1).mockResolvedValueOnce(7)

    const res = await getReview()

    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.recurrences.total).toBe(1)
    expect(body.recurrences.items[0]).toMatchObject({ id: recurrenceRow.id, status: 'SUGGESTED' })
    expect(body.transfers).toMatchObject({ total: 1, items: [{ description: 'PIX 1', date: '2026-10-05' }] })
    expect(body.uncategorized.total).toBe(7)
    expect(body.uncategorized.items).toHaveLength(2)
  })

  it('filters by user, the 90 day window and limits each group to 50 items', async () => {
    prismaMock.recurrence.findMany.mockResolvedValue([])
    prismaMock.transaction.findMany.mockResolvedValue([])

    await getReview()

    const recurrenceQuery = prismaMock.recurrence.findMany.mock.calls[0][0]
    expect(recurrenceQuery).toMatchObject({
      where: { userId: userA, status: 'SUGGESTED' },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    const [transfers, uncategorized] = prismaMock.transaction.findMany.mock.calls.map((call) => call[0])
    const since = new Date('2026-07-22T00:00:00Z')
    expect(transfers).toMatchObject({
      where: {
        userId: userA,
        isTransfer: true,
        transferPairId: null,
        transferPairOf: null,
        transferLocked: false,
        date: { gte: since },
      },
      orderBy: { date: 'desc' },
      take: 50,
    })
    expect(uncategorized).toMatchObject({
      where: { userId: userA, category: null, isTransfer: false, date: { gte: since } },
      orderBy: { date: 'desc' },
      take: 50,
    })
  })

  it('401 without token', async () => {
    const app = await buildTestApp(getTransactionReview)
    const res = await app.inject({ method: 'GET', url: '/transactions/review' })
    expect(res.statusCode).toBe(401)
  })
})
