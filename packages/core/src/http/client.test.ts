import ky, { HTTPError } from 'ky'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createApiClient, type SessionAdapter } from './client'

const BASE_URL = 'http://api.test'
const REFRESH_PATH = '/sessions/refresh'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

// A stateful token store, like the web cookie: the client re-reads it on every
// request, so storing a new token changes what the next request sends.
function createTokenStore(initial: string | undefined) {
  let token = initial
  return {
    get: () => token,
    set: (value: string) => {
      token = value
    },
  }
}

// The refresh goes through the stubbed `fetch` too, so its failures are the
// real `HTTPError`/`TypeError` that ky raises.
function createSession(
  store: ReturnType<typeof createTokenStore>,
): SessionAdapter & {
  refreshAccessToken: ReturnType<typeof vi.fn<() => Promise<string>>>
  onSessionEnded: ReturnType<typeof vi.fn<() => void>>
} {
  return {
    getAccessToken: store.get,
    refreshAccessToken: vi.fn(async () => {
      const { token } = await ky
        .post(`${BASE_URL}${REFRESH_PATH}`, { retry: 0 })
        .json<{ token: string }>()
      store.set(token)
      return token
    }),
    onSessionEnded: vi.fn(),
  }
}

function buildClient(session: SessionAdapter) {
  return createApiClient({
    baseUrl: BASE_URL,
    isRefreshRequest: (url) => url.pathname.endsWith(REFRESH_PATH),
    session,
  })
}

function isRefreshCall(input: Request) {
  return new URL(input.url).pathname.endsWith(REFRESH_PATH)
}

describe('createApiClient', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the access token as a Bearer header', async () => {
    const session = createSession(createTokenStore('valid-token'))
    const fetchMock = vi.fn(async (_input: Request) =>
      jsonResponse(200, { ok: true }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await buildClient(session).get('transactions').json()

    const sent = fetchMock.mock.calls[0][0]
    expect(sent.headers.get('authorization')).toBe('Bearer valid-token')
    expect(session.refreshAccessToken).not.toHaveBeenCalled()
  })

  it('refreshes once for parallel 401s and retries each request with the new token', async () => {
    const session = createSession(createTokenStore('expired-token'))
    const fetchMock = vi.fn(async (input: Request) => {
      if (isRefreshCall(input)) return jsonResponse(201, { token: 'new-token' })
      return input.headers.get('authorization') === 'Bearer new-token'
        ? jsonResponse(200, { ok: true })
        : jsonResponse(401, {})
    })
    vi.stubGlobal('fetch', fetchMock)

    const api = buildClient(session)
    const results = await Promise.all([
      api.get('transactions').json(),
      api.get('accounts').json(),
      api.get('recurrences').json(),
    ])

    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }])
    expect(session.refreshAccessToken).toHaveBeenCalledTimes(1)
  })

  it('ends the session when the refresh is refused with 401', async () => {
    const session = createSession(createTokenStore('expired-token'))
    // Both the original request and the refresh answer 401.
    const fetchMock = vi.fn(async (_input: Request) => jsonResponse(401, {}))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      buildClient(session).get('transactions').json(),
    ).rejects.toThrow()
    expect(session.onSessionEnded).toHaveBeenCalledTimes(1)
  })

  it('rethrows without ending the session when the refresh fails with 503', async () => {
    const session = createSession(createTokenStore('expired-token'))
    const fetchMock = vi.fn(async (input: Request) =>
      isRefreshCall(input) ? jsonResponse(503, {}) : jsonResponse(401, {}),
    )
    vi.stubGlobal('fetch', fetchMock)

    const error = await buildClient(session)
      .get('transactions')
      .json()
      .catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(HTTPError)
    expect(error instanceof HTTPError && error.response.status).toBe(503)
    expect(session.onSessionEnded).not.toHaveBeenCalled()
    const originalRequests = fetchMock.mock.calls.filter(
      ([input]) => !isRefreshCall(input),
    )
    expect(originalRequests).toHaveLength(1)
  })

  it('retries with the token another tab stored when its own refresh loses the race', async () => {
    const store = createTokenStore('expired-token')
    const session = createSession(store)
    const fetchMock = vi.fn(async (input: Request) => {
      if (isRefreshCall(input)) {
        // This tab's refresh token was already rotated by another tab, which
        // stored its new access token before this refresh was refused.
        store.set('token-from-another-tab')
        return jsonResponse(401, {})
      }
      return input.headers.get('authorization') ===
        'Bearer token-from-another-tab'
        ? jsonResponse(200, { ok: true })
        : jsonResponse(401, {})
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await buildClient(session).get('transactions').json()

    expect(result).toEqual({ ok: true })
    expect(session.onSessionEnded).not.toHaveBeenCalled()
  })

  it('does not refresh when the 401 came from a request without token', async () => {
    const session = createSession(createTokenStore(undefined))
    const fetchMock = vi.fn(async (_input: Request) => jsonResponse(401, {}))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      buildClient(session).post('password/reset', { json: {} }).json(),
    ).rejects.toThrow()
    expect(session.refreshAccessToken).not.toHaveBeenCalled()
    expect(session.onSessionEnded).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('getApi', () => {
  it('getApi throws before configureApi', async () => {
    vi.resetModules()
    const fresh = await import('./client')
    expect(() => fresh.getApi()).toThrow('API client is not configured')
  })

  it('returns the client given to configureApi', async () => {
    vi.resetModules()
    const fresh = await import('./client')
    const client = fresh.createApiClient({
      baseUrl: BASE_URL,
      isRefreshRequest: () => false,
      session: createSession(createTokenStore(undefined)),
    })
    fresh.configureApi(client)
    expect(fresh.getApi()).toBe(client)
  })
})
