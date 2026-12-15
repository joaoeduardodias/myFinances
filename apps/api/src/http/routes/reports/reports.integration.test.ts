import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { toDbDate } from '@/lib/db-date'
import { addDays } from '@/lib/finance/business-days'
import { prisma } from '@/lib/prisma'
import { todayIso } from '@/lib/today'
import { authHeaders, buildTestApp, signToken } from '@/test/helpers'

import { getMonthReport } from './get-month-report'

const EMAIL_A = 'owner@reports.integration.test'
const EMAIL_B = 'other@reports.integration.test'
const TODAY = todayIso()
const MONTH = TODAY.slice(0, 7)

describe('GET /reports/month (real Postgres)', () => {
  let app: FastifyInstance

  async function headersFor(userId: string) {
    return authHeaders(await signToken(app, { sub: userId }))
  }

  let userA: string
  let userB: string

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } })
    userA = (await prisma.user.create({ data: { name: 'A', email: EMAIL_A, passwordHash: 'x' } })).id
    userB = (await prisma.user.create({ data: { name: 'B', email: EMAIL_B, passwordHash: 'x' } })).id
    const bank = await prisma.account.create({ data: { userId: userA, type: 'BANK', name: 'Conta', balanceCents: 300_000 } })
    await prisma.transaction.createMany({
      data: [
        { userId: userA, accountId: bank.id, pluggyTransactionId: `rep-in-${Date.now()}`, date: toDbDate(`${MONTH}-01`), description: 'Salário', descriptionKey: 'salario', amountCents: 1_000_000, category: 'Salário', status: 'POSTED', source: 'PLUGGY' },
        { userId: userA, accountId: bank.id, pluggyTransactionId: `rep-out-${Date.now()}`, date: toDbDate(`${MONTH}-01`), description: 'Mercado', descriptionKey: 'mercado', amountCents: -200_000, category: 'Mercado', status: 'POSTED', source: 'PLUGGY' },
      ],
    })
    const loan = {
      userId: userA,
      accountId: bank.id,
      direction: 'OUT' as const,
      dayRule: 'DAY_OF_MONTH' as const,
      dayValue: 28,
      status: 'CONFIRMED' as const,
      kind: 'LOAN' as const,
      remainingInstallments: 10,
      remainingAsOf: toDbDate(addDays(TODAY, -1)),
    }
    await prisma.recurrence.createMany({
      data: [
        { ...loan, description: 'Carro', descriptionKey: 'carro', expectedAmountCents: 150_000 },
        { ...loan, description: 'Consignado', descriptionKey: 'consignado', expectedAmountCents: 90_000, payrollDeduction: true },
      ],
    })
    app = await buildTestApp(getMonthReport)
  })

  afterAll(async () => {
    await app?.close()
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } })
    await prisma.$disconnect()
  })

  it('requires authentication', async () => {
    expect((await app.inject({ method: 'GET', url: '/reports/month' })).statusCode).toBe(401)
  })

  it('reports the owner month, leaving payroll-deducted loans out of debts', async () => {
    const res = await app.inject({ method: 'GET', url: '/reports/month', headers: await headersFor(userA) })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.split.incomeCents).toBe(1_000_000)
    const debts = body.score.parts.find((p: { key: string }) => p.key === 'DEBTS')
    expect(debts.ratio).toBeCloseTo(0.15)
  })

  it('shows nothing of another user', async () => {
    const res = await app.inject({ method: 'GET', url: '/reports/month', headers: await headersFor(userB) })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.split.incomeCents).toBe(0)
    expect(body.categories).toEqual([])
    expect(body.score.total).toBeNull()
  })
})
