import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureApi, createApiClient } from './http/client'

import { dashboardQuery } from './queries'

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
