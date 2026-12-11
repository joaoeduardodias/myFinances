import { describe, expect, it } from 'vitest'

import {
  CONNECTION_QUERY_KEYS,
  connectionStatusLabel,
  connectionsSummary,
  consentInfo,
  isConnectionProblem,
  isRevoked,
  recentImportFilters,
} from './connections'
import type { Connection } from './http/connections'

// 15:00 UTC is noon in São Paulo: the civil day is unambiguous.
const NOW = new Date('2026-12-11T15:00:00Z')

function connection(over: Partial<Connection> = {}): Connection {
  return {
    id: 'c1',
    connectorName: 'MeuPluggy',
    status: 'UPDATED',
    consentExpiresAt: null,
    lastSyncedAt: null,
    lastError: null,
    accounts: [],
    ...over,
  }
}

describe('connectionStatusLabel', () => {
  it.each([
    ['UPDATED', 'Atualizada'],
    ['UPDATING', 'Atualizando'],
    ['OUTDATED', 'Desatualizada'],
    ['LOGIN_ERROR', 'Erro de login'],
    ['WAITING_USER_INPUT', 'Aguardando ação'],
    ['REVOKED', 'Acesso revogado'],
    ['SOMETHING_NEW', 'SOMETHING_NEW'],
  ])('%s → %s', (status, label) => {
    expect(connectionStatusLabel(status)).toBe(label)
  })
})

describe('isConnectionProblem', () => {
  it('flags the statuses that need the user', () => {
    expect(
      ['LOGIN_ERROR', 'OUTDATED', 'WAITING_USER_INPUT'].every(
        isConnectionProblem,
      ),
    ).toBe(true)
    expect(['UPDATED', 'UPDATING', 'REVOKED'].some(isConnectionProblem)).toBe(
      false,
    )
  })
})

describe('isRevoked', () => {
  it('is true only for REVOKED', () => {
    expect(isRevoked(connection({ status: 'REVOKED' }))).toBe(true)
    expect(isRevoked(connection())).toBe(false)
  })
})

describe('consentInfo', () => {
  it('is null without an expiry date', () => {
    expect(consentInfo(null, NOW)).toBeNull()
  })

  it('shows the days left and the date, calm when far', () => {
    expect(consentInfo('2027-01-25T15:00:00Z', NOW)).toEqual({
      text: 'Vence em 45 dias (25/01/2027)',
      tone: 'ok',
    })
  })

  it('warns with less than 30 days', () => {
    expect(consentInfo('2026-12-21T15:00:00Z', NOW)).toEqual({
      text: 'Vence em 10 dias (21/12/2026)',
      tone: 'warning',
    })
  })

  it('says tomorrow and today', () => {
    expect(consentInfo('2026-12-12T15:00:00Z', NOW)?.text).toBe(
      'Vence amanhã (12/12/2026)',
    )
    expect(consentInfo('2026-12-11T20:00:00Z', NOW)?.text).toBe(
      'Vence hoje (11/12/2026)',
    )
  })

  it('uses the São Paulo day of the expiry instant', () => {
    // 02:00 UTC on the 13th is still the 12th in São Paulo.
    expect(consentInfo('2026-12-13T02:00:00Z', NOW)?.text).toBe(
      'Vence amanhã (12/12/2026)',
    )
  })

  it('says expired after the date', () => {
    expect(consentInfo('2026-12-01T15:00:00Z', NOW)).toEqual({
      text: 'Autorização vencida',
      tone: 'expired',
    })
  })
})

describe('connectionsSummary', () => {
  it('counts connections and sums bank balances and card bills, revoked included', () => {
    const summary = connectionsSummary([
      connection({
        accounts: [
          {
            id: 'a1',
            name: 'Conta',
            type: 'BANK',
            balanceCents: 100_000,
            creditLimitCents: null,
          },
          {
            id: 'a2',
            name: 'Cartão',
            type: 'CREDIT',
            balanceCents: 30_000,
            creditLimitCents: 500_000,
          },
        ],
      }),
      connection({
        id: 'c2',
        status: 'REVOKED',
        accounts: [
          {
            id: 'a3',
            name: 'Poupança',
            type: 'BANK',
            balanceCents: 5_000,
            creditLimitCents: null,
          },
        ],
      }),
    ])
    expect(summary).toEqual({
      count: 2,
      balanceCents: 105_000,
      billsCents: 30_000,
    })
  })

  it('is all zero without connections', () => {
    expect(connectionsSummary([])).toEqual({
      count: 0,
      balanceCents: 0,
      billsCents: 0,
    })
  })
})

describe('recentImportFilters', () => {
  it('reads the last 12 months of the given accounts, newest first', () => {
    expect(recentImportFilters(['a1', 'a2'], '2026-12-11')).toEqual({
      from: '2025-12-11',
      to: '2026-12-11',
      accountIds: ['a1', 'a2'],
      page: 1,
      sort: { column: 'date', order: 'desc' },
    })
  })
})

describe('CONNECTION_QUERY_KEYS', () => {
  it('refreshes investments and debts, which come with each sync', () => {
    expect(CONNECTION_QUERY_KEYS).toEqual(
      expect.arrayContaining(['investments', 'debts']),
    )
  })
})
