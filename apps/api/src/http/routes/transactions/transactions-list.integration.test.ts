import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { toDbDate } from '@/lib/db-date'
import { descriptionKey } from '@/lib/finance/description-key'
import { prisma } from '@/lib/prisma'
import { authHeaders, buildTestApp, signToken } from '@/test/helpers'

import { exportTransactions } from './export-transactions'
import { getTransactions } from './get-transactions'

const EMAIL = 'list@transactions-list.integration.test'

describe('GET /transactions (Postgres real)', () => {
  let app: FastifyInstance
  let headers: Record<string, string>
  let userId: string
  let bankId: string
  let walletId: string
  let cardId: string

  async function tx(accountId: string, date: string, amountCents: number, description: string, extra: object = {}) {
    await prisma.transaction.create({
      data: {
        userId,
        accountId,
        date: toDbDate(date),
        description,
        descriptionKey: descriptionKey(description),
        amountCents,
        status: 'POSTED',
        source: 'PLUGGY',
        ...extra,
      },
    })
  }

  async function list(query: string) {
    const res = await app.inject({ method: 'GET', url: `/transactions?${query}`, headers })
    expect(res.statusCode).toBe(200)
    return res.json()
  }

  const descriptions = (body: { transactions: { description: string }[] }) =>
    body.transactions.map((t) => t.description)

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    const user = await prisma.user.create({ data: { name: 'List', email: EMAIL, passwordHash: 'x' } })
    userId = user.id
    const [bank, wallet, card] = await Promise.all([
      prisma.account.create({ data: { userId, type: 'BANK', name: 'Caixa', balanceCents: 0 } }),
      prisma.account.create({ data: { userId, type: 'WALLET', name: 'Carteira', balanceCents: 0 } }),
      prisma.account.create({ data: { userId, type: 'CREDIT', name: 'Cartão', balanceCents: 0 } }),
    ])
    bankId = bank.id
    walletId = wallet.id
    cardId = card.id
    app = await buildTestApp(getTransactions, exportTransactions)
    headers = authHeaders(await signToken(app, { sub: userId }))
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await app.close()
  })

  describe('with a month of mixed accounts', () => {
    beforeAll(async () => {
      await tx(bankId, '2026-03-01', 500_000, 'SALARIO')
      await tx(bankId, '2026-03-02', -10_000, 'MERCADO')
      await tx(walletId, '2026-03-02', -2_000, 'PADARIA')
      await tx(cardId, '2026-03-03', -30_000, 'LOJA')
      await tx(cardId, '2026-03-03', 5_000, 'ESTORNO LOJA')
      // Bill payment: transfer on both sides, must not be counted twice.
      await tx(bankId, '2026-03-04', -25_000, 'PAGAMENTO FATURA', { isTransfer: true })
      await tx(cardId, '2026-03-04', 25_000, 'PAGAMENTO RECEBIDO', { isTransfer: true })
    })

    it('card purchases are listed and the bill payment is not counted twice', async () => {
      const body = await list('from=2026-03-01&to=2026-03-04')
      expect(descriptions(body)).toContain('LOJA')
      // Card purchase 30000 + bank 10000 + wallet 2000; the refund is income.
      expect(body.totals.expenseCents).toBe(-42_000)
    })

    it('card refund counts as income', async () => {
      const body = await list('from=2026-03-01&to=2026-03-04')
      expect(body.totals.incomeCents).toBe(505_000)
      expect(body.totals.netCents).toBe(463_000)
    })

    it('filters by account type', async () => {
      const body = await list('from=2026-03-01&to=2026-03-04&accountType=CREDIT')
      expect(body.totals).toEqual({ incomeCents: 5_000, expenseCents: -30_000, netCents: -25_000 })
    })

    it('a date with only transfers has zero net', async () => {
      const body = await list('from=2026-03-04&to=2026-03-04&kind=transfer')
      expect(body.days).toEqual([{ date: '2026-03-04', netCents: 0 }])
    })
  })

  describe('pagination', () => {
    beforeAll(async () => {
      for (let i = 0; i < 60; i += 1) {
        await tx(bankId, `2026-04-${String((i % 3) + 1).padStart(2, '0')}`, -100, `COMPRA ${i}`)
      }
    })

    it('totals cover the whole filter, not just the page', async () => {
      const body = await list('from=2026-04-01&to=2026-04-30')
      expect(body.transactions).toHaveLength(50)
      expect(body.totalPages).toBe(2)
      expect(body.totals).toEqual({ incomeCents: 0, expenseCents: -6_000, netCents: -6_000 })
    })

    it('day net covers the whole day when the page cuts it', async () => {
      const first = await list('from=2026-04-01&to=2026-04-30&sort=date&order=asc')
      const second = await list('from=2026-04-01&to=2026-04-30&sort=date&order=asc&page=2')
      // 20 per day: page 1 ends in the middle of day 3 (50 = 20 + 20 + 10).
      expect(first.days).toEqual([
        { date: '2026-04-01', netCents: -2_000 },
        { date: '2026-04-02', netCents: -2_000 },
        { date: '2026-04-03', netCents: -2_000 },
      ])
      expect(second.days).toEqual([{ date: '2026-04-03', netCents: -2_000 }])
    })
  })

  describe('export', () => {
    it('exports the same rows and order as the list for the same filters', async () => {
      const filters = 'from=2026-04-01&to=2026-04-30&sort=description&order=desc'
      const listed = [
        ...(await list(filters)).transactions,
        ...(await list(`${filters}&page=2`)).transactions,
      ].map((t: { description: string }) => t.description)

      const res = await app.inject({ method: 'GET', url: `/transactions/export?${filters}`, headers })
      expect(res.statusCode).toBe(200)
      const [, ...lines] = res.body.trimEnd().split('\r\n')
      expect(lines.map((line) => line.split(';')[1])).toEqual(listed)
      expect(lines).toHaveLength(60)
    })
  })

  describe('search', () => {
    beforeAll(async () => {
      await tx(bankId, '2026-05-01', -1_500, 'CAFÉ DO ZÉ')
      await tx(bankId, '2026-05-02', -4_250, 'TARIFA')
      await tx(bankId, '2026-05-03', -900, 'DESCONTO 10% LOJA')
    })

    it('q "cafe" finds "CAFÉ DO ZÉ"', async () => {
      expect(descriptions(await list('q=cafe&from=2026-05-01&to=2026-05-31'))).toEqual(['CAFÉ DO ZÉ'])
    })

    it('q "42,50" finds the -4250 transaction', async () => {
      const body = await list(`q=${encodeURIComponent('42,50')}&from=2026-05-01&to=2026-05-31`)
      expect(descriptions(body)).toEqual(['TARIFA'])
    })

    it('q "%" matches only descriptions with a literal percent', async () => {
      const body = await list(`q=${encodeURIComponent('%')}&from=2026-05-01&to=2026-05-31`)
      expect(descriptions(body)).toEqual(['DESCONTO 10% LOJA'])
    })
  })
})
