import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authHeaders, buildTestApp, makePrismaMock, resetPrismaMocks, signToken, uuid } from '@/test/helpers'

const prismaMock = makePrismaMock()
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

const { exportTransactions } = await import('./export-transactions')

const userId = uuid('user-a')

async function get(url: string, withToken = true) {
  const app = await buildTestApp(exportTransactions)
  const headers = withToken ? authHeaders(await signToken(app, { sub: userId })) : undefined
  return app.inject({ method: 'GET', url, headers })
}

const row = (overrides: object = {}) => ({
  date: new Date('2026-10-05T00:00:00Z'),
  description: 'IFOOD',
  amountCents: -123456,
  category: null,
  isTransfer: false,
  source: 'PLUGGY',
  account: { name: 'Nubank', type: 'BANK' },
  ...overrides,
})

beforeEach(() => resetPrismaMocks(prismaMock))

describe('GET /transactions/export', () => {
  it('returns the csv with the brazilian format and the file name', async () => {
    prismaMock.transaction.count.mockResolvedValue(3)
    prismaMock.transaction.findMany.mockResolvedValue([
      row(),
      row({
        description: '=EVIL',
        amountCents: 500,
        category: 'Mercado',
        isTransfer: true,
        source: 'MANUAL',
        account: { name: 'Carteira', type: 'WALLET' },
      }),
      row({ source: 'SYSTEM', account: { name: 'Visa', type: 'CREDIT' } }),
    ])

    const res = await get('/transactions/export?from=2026-10-01&to=2026-10-31&sort=amount&order=asc')

    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8')
    expect(res.headers['content-disposition']).toBe('attachment; filename="extrato-2026-10-01-a-2026-10-31.csv"')
    expect(res.body).toBe(
      '﻿Data;Descrição;Conta;Tipo de conta;Categoria;Origem;Valor;Transferência\r\n' +
        '05/10/2026;IFOOD;Nubank;Conta;;Pluggy;-1234,56;Não\r\n' +
        "05/10/2026;'=EVIL;Carteira;Carteira;Mercado;Lançado à mão;5,00;Sim\r\n" +
        '05/10/2026;IFOOD;Visa;Cartão;;Pluggy;-1234,56;Não\r\n',
    )
    const args = prismaMock.transaction.findMany.mock.calls[0][0]
    expect(args.orderBy[0]).toEqual({ amountCents: 'asc' })
    expect(args.skip).toBeUndefined()
    expect(args.take).toBeUndefined()
  })

  it('requires from and to', async () => {
    expect((await get('/transactions/export?to=2026-10-31')).statusCode).toBe(400)
    expect((await get('/transactions/export?from=2026-10-01')).statusCode).toBe(400)
    expect(prismaMock.transaction.findMany).not.toHaveBeenCalled()
  })

  it('rejects more than 10000 rows with 400 without loading them', async () => {
    prismaMock.transaction.count.mockResolvedValue(10_001)
    const res = await get('/transactions/export?from=2026-01-01&to=2026-12-31')
    expect(res.statusCode).toBe(400)
    expect(res.json().message).toBe('Período grande demais para exportar. Escolha um período menor.')
    expect(prismaMock.transaction.findMany).not.toHaveBeenCalled()
  })

  it('rejects from after to', async () => {
    const res = await get('/transactions/export?from=2026-10-31&to=2026-10-01')
    expect(res.statusCode).toBe(400)
    expect(prismaMock.transaction.count).not.toHaveBeenCalled()
  })

  it('401 without token', async () => {
    const res = await get('/transactions/export?from=2026-10-01&to=2026-10-31', false)
    expect(res.statusCode).toBe(401)
  })
})
