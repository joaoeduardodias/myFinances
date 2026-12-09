import { describe, expect, it } from 'vitest'

import { buildTransactionWhere, transactionFiltersQuery } from './transaction-filters'

const userId = '00000000-0000-4000-8000-000000000001'
const accountA = '00000000-0000-4000-8000-0000000000a1'
const accountB = '00000000-0000-4000-8000-0000000000a2'

function where(query: Record<string, unknown> = {}) {
  return buildTransactionWhere(userId, transactionFiltersQuery.parse(query))
}

describe('buildTransactionWhere', () => {
  it('includes card accounts without accountType', () => {
    const result = where()
    expect(JSON.stringify(result)).not.toContain('CREDIT')
    expect(result.AND).toEqual(expect.arrayContaining([{ userId }]))
  })

  it('accountType CREDIT filters by account type', () => {
    expect(where({ accountType: 'CREDIT' }).AND).toEqual(
      expect.arrayContaining([{ account: { type: 'CREDIT' } }]),
    )
  })

  it('source PLUGGY includes SYSTEM credits', () => {
    expect(where({ source: 'PLUGGY' }).AND).toEqual(
      expect.arrayContaining([{ source: { in: ['PLUGGY', 'SYSTEM'] } }]),
    )
    expect(where({ source: 'MANUAL' }).AND).toEqual(expect.arrayContaining([{ source: 'MANUAL' }]))
  })

  it('q matches description, normalized key and exact amount', () => {
    expect(where({ q: '  Café  42,50 ' }).AND).toEqual(
      expect.arrayContaining([
        {
          OR: [
            { description: { contains: 'Café  42,50', mode: 'insensitive' } },
            { descriptionKey: { contains: 'cafe 42,50' } },
          ],
        },
      ]),
    )
    const withAmount = where({ q: '42,50' }).AND as object[]
    expect(withAmount).toEqual(
      expect.arrayContaining([
        {
          OR: [
            { description: { contains: '42,50', mode: 'insensitive' } },
            { descriptionKey: { contains: '42,50' } },
            { amountCents: { in: [4250, -4250] } },
          ],
        },
      ]),
    )
  })

  it('q without amount only matches text', () => {
    const serialized = JSON.stringify(where({ q: 'Café' }))
    expect(serialized).not.toContain('amountCents')
    expect(serialized).toContain('"descriptionKey":{"contains":"cafe"}')
  })

  it('q escapes LIKE wildcards so they match literally', () => {
    expect(JSON.stringify(where({ q: '10%_' }))).toContain('"contains":"10\\\\%\\\\_"')
  })

  it('ignores a blank q', () => {
    expect(JSON.stringify(where({ q: '   ' }))).not.toContain('contains')
  })

  it('several accountIds become an in filter', () => {
    expect(where({ accountId: [accountA, accountB] }).AND).toEqual(
      expect.arrayContaining([{ accountId: { in: [accountA, accountB] } }]),
    )
    expect(where({ accountId: accountA }).AND).toEqual(
      expect.arrayContaining([{ accountId: { in: [accountA] } }]),
    )
  })
})
