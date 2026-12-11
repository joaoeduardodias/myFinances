import { randomUUID } from 'node:crypto'

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PluggyClient } from '@/lib/pluggy/client'
import { prisma } from '@/lib/prisma'

import { syncConnection } from './sync-connection'
import { syncHoldings } from './sync-holdings'

const EMAIL_DOMAIN = '@holdings.integration.test'

let run: string
let userId: string

/** Pluggy ids are unique across the whole database: each test gets its own prefix. */
const pid = (name: string) => `${run}-${name}`

function investment(name: string, extra: Record<string, unknown> = {}) {
  return {
    id: pid(name),
    name: `CDB ${name}`,
    type: 'FIXED_INCOME',
    subtype: 'CDB',
    issuer: 'BANCO X',
    balance: 1000,
    amountOriginal: 900,
    rate: 100,
    rateType: 'CDI',
    dueDate: '2028-12-03T00:00:00.000Z',
    status: 'ACTIVE',
    ...extra,
  }
}

function loan(name: string, extra: Record<string, unknown> = {}) {
  return {
    id: pid(name),
    productName: `Contrato ${name}`,
    type: 'CREDITO_PESSOAL_SEM_CONSIGNACAO',
    CET: 0.2,
    installmentPeriodicity: 'MONTHLY',
    nextInstallmentAmount: 300,
    payments: { contractOutstandingBalance: 5000 },
    ...extra,
  }
}

function fakeClient(holdings: { investments?: () => Promise<unknown[]>; loans?: () => Promise<unknown[]> }): PluggyClient {
  return {
    getItem: vi.fn(async (id: string) => ({ id, status: 'UPDATED', connector: { name: 'Banco' }, error: null })),
    listAccounts: vi.fn(async () => []),
    listTransactions: vi.fn(async () => []),
    listBills: vi.fn(async () => []),
    listInvestments: vi.fn(holdings.investments ?? (async () => [])),
    listLoans: vi.fn(holdings.loans ?? (async () => [])),
    registerWebhook: vi.fn(async () => undefined),
    createConnectToken: vi.fn(async () => 'connect-token'),
    deleteItem: vi.fn(async () => undefined),
  }
}

async function createConnection(owner = userId) {
  return prisma.connection.create({
    data: { userId: owner, pluggyItemId: pid(`item-${randomUUID()}`), connectorName: 'Banco', status: 'UPDATED' },
  })
}

const storedInvestments = () =>
  prisma.investment.findMany({ where: { userId }, orderBy: { name: 'asc' } })
const storedLoans = () => prisma.loan.findMany({ where: { userId }, orderBy: { productName: 'asc' } })

async function cleanUp() {
  await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } })
}

beforeEach(async () => {
  await cleanUp()
  run = randomUUID().slice(0, 8)
  const user = await prisma.user.create({ data: { name: 'Holdings', email: `${run}${EMAIL_DOMAIN}`, passwordHash: 'x' } })
  userId = user.id
})

afterAll(cleanUp)

describe('syncHoldings', () => {
  it('stores active investments and loans, skipping withdrawals, overdraft limits and invalid items', async () => {
    const connection = await createConnection()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await syncHoldings(
      fakeClient({
        investments: async () => [
          investment('a'),
          investment('gone', { status: 'TOTAL_WITHDRAWAL' }),
          { id: pid('broken'), name: 'sem saldo' },
        ],
        loans: async () => [loan('a'), loan('limite', { type: 'CHEQUE_ESPECIAL' }), { id: pid('bad') }],
      }),
      connection,
    )

    const investments = await storedInvestments()
    expect(investments).toHaveLength(1)
    expect(investments[0]).toMatchObject({
      connectionId: connection.id,
      name: 'CDB a',
      balanceCents: 100000,
      investedCents: 90000,
      rateType: 'CDI',
      dueDate: new Date('2028-12-03T00:00:00Z'),
    })
    const loans = await storedLoans()
    expect(loans).toHaveLength(1)
    expect(loans[0]).toMatchObject({ productName: 'Contrato a', outstandingBalanceCents: 500000, annualRate: 0.2, nextInstallmentCents: 30000 })
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('updates what changed and removes what vanished from Pluggy', async () => {
    const connection = await createConnection()
    await syncHoldings(
      fakeClient({ investments: async () => [investment('a'), investment('b')], loans: async () => [loan('a'), loan('b')] }),
      connection,
    )

    await syncHoldings(
      fakeClient({
        investments: async () => [investment('a', { balance: 1500 }), investment('b', { status: 'TOTAL_WITHDRAWAL' })],
        loans: async () => [loan('b', { payments: { contractOutstandingBalance: 4000 } })],
      }),
      connection,
    )

    expect((await storedInvestments()).map((i) => [i.name, i.balanceCents])).toEqual([['CDB a', 150000]])
    expect((await storedLoans()).map((l) => [l.productName, l.outstandingBalanceCents])).toEqual([['Contrato b', 400000]])
  })

  it('keeps stored items when Pluggy returns an empty list, which may be a failure', async () => {
    const connection = await createConnection()
    await syncHoldings(fakeClient({ investments: async () => [investment('a')], loans: async () => [loan('a')] }), connection)

    await syncHoldings(fakeClient({}), connection)

    expect(await storedInvestments()).toHaveLength(1)
    expect(await storedLoans()).toHaveLength(1)
  })

  it('a failing product keeps its stored items and does not stop the other one', async () => {
    const connection = await createConnection()
    await syncHoldings(fakeClient({ investments: async () => [investment('a')] }), connection)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    await syncHoldings(
      fakeClient({
        investments: async () => {
          throw new Error('Pluggy 500')
        },
        loans: async () => [loan('a')],
      }),
      connection,
    )

    expect(await storedInvestments()).toHaveLength(1)
    expect(await storedLoans()).toHaveLength(1)
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it("never overwrites another user's item with the same Pluggy id", async () => {
    const other = await prisma.user.create({ data: { name: 'Other', email: `other-${run}${EMAIL_DOMAIN}`, passwordHash: 'x' } })
    const otherConnection = await createConnection(other.id)
    await syncHoldings(fakeClient({ investments: async () => [investment('a')] }), otherConnection)
    const connection = await createConnection()

    await syncHoldings(fakeClient({ investments: async () => [investment('a', { balance: 1 })] }), connection)

    expect(await storedInvestments()).toHaveLength(0)
    const theirs = await prisma.investment.findMany({ where: { userId: other.id } })
    expect(theirs.map((i) => i.balanceCents)).toEqual([100000])
  })

  it('deleting the connection deletes its investments and loans', async () => {
    const connection = await createConnection()
    await syncHoldings(fakeClient({ investments: async () => [investment('a')], loans: async () => [loan('a')] }), connection)

    await prisma.connection.delete({ where: { id: connection.id } })

    expect(await storedInvestments()).toHaveLength(0)
    expect(await storedLoans()).toHaveLength(0)
  })
})

describe('syncConnection with holdings', () => {
  it('stores holdings and still finishes when a product fails', async () => {
    const connection = await createConnection()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    await syncConnection(connection.id, {
      client: fakeClient({
        investments: async () => {
          throw new Error('Pluggy 500')
        },
        loans: async () => [loan('a')],
      }),
    })

    const after = await prisma.connection.findUniqueOrThrow({ where: { id: connection.id } })
    expect(after.lastSyncedAt).not.toBeNull()
    expect(after.lastError).toBeNull()
    expect(await storedLoans()).toHaveLength(1)
    error.mockRestore()
  })
})
