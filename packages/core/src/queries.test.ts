import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureApi, createApiClient } from './http/client'

import {
  dashboardQuery,
  transactionReviewQuery,
  transactionsQueryKey,
} from './queries'
import type { StatementFilters } from './statement-filters'

describe('dashboardQuery', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses the dashboard key and calls GET dashboard', async () => {
    const body = { totals: { balance: 1 } }
    const fetchMock = vi.fn(
      async (_input: Request) =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    configureApi(
      createApiClient({
        baseUrl: 'http://api.test',
        isRefreshRequest: () => false,
        session: {
          getAccessToken: () => 'token',
          refreshAccessToken: async () => 'token',
          onSessionEnded: () => {},
        },
      }),
    )

    const query = dashboardQuery()

    expect(query.queryKey).toEqual(['dashboard'])
    await expect(query.queryFn()).resolves.toEqual(body)
    expect(new URL(fetchMock.mock.calls[0][0].url).pathname).toBe('/dashboard')
  })
})

describe('transaction queries', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('transactionsQueryKey carries the filters', () => {
    const filters: StatementFilters = {
      from: '2026-12-01',
      to: '2026-12-31',
      accountIds: [],
      page: 1,
      sort: { column: 'date', order: 'desc' },
    }
    expect(transactionsQueryKey(filters)).toEqual(['transactions', filters])
  })

  it('transactionReviewQuery uses its key and calls GET transactions/review', async () => {
    const body = { recurrences: { total: 0, items: [] } }
    const fetchMock = vi.fn(
      async (_input: Request) =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    configureApi(
      createApiClient({
        baseUrl: 'http://api.test',
        isRefreshRequest: () => false,
        session: {
          getAccessToken: () => 'token',
          refreshAccessToken: async () => 'token',
          onSessionEnded: () => {},
        },
      }),
    )

    const query = transactionReviewQuery()

    expect(query.queryKey).toEqual(['transaction-review'])
    await expect(query.queryFn()).resolves.toEqual(body)
    expect(new URL(fetchMock.mock.calls[0][0].url).pathname).toBe(
      '/transactions/review',
    )
  })
})
