import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { toDbDate } from '@/lib/db-date'
import { addDays } from '@/lib/finance/business-days'
import { prisma } from '@/lib/prisma'
import { todayIso } from '@/lib/today'
import { authHeaders, buildTestApp, signToken } from '@/test/helpers'

import { dismissRecurrence } from '../recurrences/dismiss-recurrence'
import { getTransactionReview } from './get-transaction-review'
import { updateTransactionCategory } from './update-transaction-category'
import { updateTransactionTransfer } from './update-transaction-transfer'

const EMAIL = 'review@transaction-review.integration.test'

describe('GET /transactions/review (Postgres real)', () => {
  let app: FastifyInstance
  let headers: Record<string, string>
  let userId: string
  let caixaId: string
  let bradescoId: string
  const today = todayIso()

  async function tx(accountId: string, date: string, amountCents: number, extra: object = {}) {
    const created = await prisma.transaction.create({
      data: {
        userId,
        accountId,
        date: toDbDate(date),
        description: 'PIX',
        descriptionKey: 'pix',
        amountCents,
        status: 'POSTED',
        source: 'PLUGGY',
        category: 'Outros',
        ...extra,
      },
    })
    return created.id
  }

  async function review() {
    const res = await app.inject({ method: 'GET', url: '/transactions/review', headers })
    expect(res.statusCode).toBe(200)
    return res.json() as {
      recurrences: { total: number; items: { id: string }[] }
      transfers: { total: number; items: { id: string }[] }
      uncategorized: { total: number; items: { id: string }[] }
    }
  }

  async function setTransfer(id: string, isTransfer: boolean) {
    const res = await app.inject({
      method: 'PATCH',
      url: `/transactions/${id}/transfer`,
      headers,
      payload: { isTransfer },
    })
    expect(res.statusCode).toBe(204)
  }

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    const user = await prisma.user.create({ data: { name: 'Review', email: EMAIL, passwordHash: 'x' } })
    userId = user.id
    const [caixa, bradesco] = await Promise.all(
      ['Caixa', 'Bradesco'].map((name) =>
        prisma.account.create({ data: { userId, type: 'BANK', name, balanceCents: 0 } }),
      ),
    )
    caixaId = caixa.id
    bradescoId = bradesco.id
    app = await buildTestApp(
      getTransactionReview,
      updateTransactionTransfer,
      updateTransactionCategory,
      dismissRecurrence,
    )
    headers = authHeaders(await signToken(app, { sub: userId }))
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await app.close()
  })

  it('confirmed transfer leaves the queue and does not come back', async () => {
    const id = await tx(caixaId, addDays(today, -1), -12_345, { isTransfer: true })
    expect((await review()).transfers.items.map((item) => item.id)).toContain(id)

    await setTransfer(id, true)

    expect((await review()).transfers.items.map((item) => item.id)).not.toContain(id)
    expect((await review()).transfers.items.map((item) => item.id)).not.toContain(id)
  })

  it('two unpaired legs of each other: confirming one pairs both and both leave', async () => {
    const out = await tx(caixaId, addDays(today, -2), -23_456, { isTransfer: true })
    const inflow = await tx(bradescoId, addDays(today, -2), 23_456, { isTransfer: true })
    const ids = (await review()).transfers.items.map((item) => item.id)
    expect(ids).toEqual(expect.arrayContaining([out, inflow]))

    await setTransfer(out, true)

    const after = (await review()).transfers.items.map((item) => item.id)
    expect(after).not.toContain(out)
    expect(after).not.toContain(inflow)
  })

  it('unmarked transfer leaves the queue', async () => {
    const id = await tx(caixaId, addDays(today, -3), -34_567, { isTransfer: true })

    await setTransfer(id, false)

    expect((await review()).transfers.items.map((item) => item.id)).not.toContain(id)
  })

  it('dismissed suggestion leaves the queue', async () => {
    const suggestion = await prisma.recurrence.create({
      data: {
        userId,
        accountId: caixaId,
        description: 'Academia',
        descriptionKey: 'academia',
        direction: 'OUT',
        expectedAmountCents: 9_900,
        dayRule: 'DAY_OF_MONTH',
        dayValue: 5,
        status: 'SUGGESTED',
      },
    })
    const before = await review()
    expect(before.recurrences.items.map((item) => item.id)).toContain(suggestion.id)

    const res = await app.inject({ method: 'POST', url: `/recurrences/${suggestion.id}/dismiss`, headers })
    expect(res.statusCode).toBeLessThan(300)

    const after = await review()
    expect(after.recurrences.items.map((item) => item.id)).not.toContain(suggestion.id)
    expect(after.recurrences.total).toBe(before.recurrences.total - 1)
  })

  it('categorized transaction leaves the queue', async () => {
    const id = await tx(caixaId, addDays(today, -4), -4_500, { category: null })
    expect((await review()).uncategorized.items.map((item) => item.id)).toContain(id)

    const res = await app.inject({
      method: 'PATCH',
      url: `/transactions/${id}/category`,
      headers,
      payload: { category: 'Mercado' },
    })
    expect(res.statusCode).toBeLessThan(300)

    expect((await review()).uncategorized.items.map((item) => item.id)).not.toContain(id)
  })

  it('transactions older than 90 days are not listed', async () => {
    const old = await tx(caixaId, addDays(today, -91), -5_600, { category: null })
    const oldTransfer = await tx(caixaId, addDays(today, -91), -6_700, { isTransfer: true })
    const edge = await tx(caixaId, addDays(today, -90), -7_800, { category: null })

    const body = await review()

    const uncategorized = body.uncategorized.items.map((item) => item.id)
    expect(uncategorized).not.toContain(old)
    expect(uncategorized).toContain(edge)
    expect(body.transfers.items.map((item) => item.id)).not.toContain(oldTransfer)
  })
})
