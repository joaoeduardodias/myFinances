import { HTTPError } from 'ky'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { configureApi, createApiClient } from './client'
import {
  logoutMobile,
  refreshMobileSession,
  signInMobile,
  signUpMobile,
} from './mobile-auth'

const BASE_URL = 'http://api.test'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function configureTestApi() {
  configureApi(
    createApiClient({
      baseUrl: BASE_URL,
      isRefreshRequest: () => false,
      session: {
        getAccessToken: () => undefined,
        refreshAccessToken: async () => {
          throw new Error('not expected')
        },
        onSessionEnded: () => {},
      },
    }),
  )
}

// ky consumes the request body after `fetch` resolves, so the mock reads it
// while handling the call.
function recordingFetch(response: () => Response) {
  const bodies: unknown[] = []
  const fetchMock = vi.fn(async (input: Request) => {
    const text = await input.text()
    bodies.push(text ? JSON.parse(text) : undefined)
    return response()
  })
  return { fetchMock, bodies }
}

describe('mobile auth', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('signInMobile sends client mobile and returns both tokens', async () => {
    configureTestApi()
    const { fetchMock, bodies } = recordingFetch(() =>
      jsonResponse(201, { token: 'access', refreshToken: 'refresh' }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const pair = await signInMobile({ email: 'a@b.com', password: 'secret' })

    expect(pair).toEqual({ token: 'access', refreshToken: 'refresh' })
    const request = fetchMock.mock.calls[0][0]
    expect(request.method).toBe('POST')
    expect(new URL(request.url).pathname).toBe('/sessions/password')
    expect(bodies[0]).toEqual({
      email: 'a@b.com',
      password: 'secret',
      client: 'mobile',
    })
  })

  it('signUpMobile sends client mobile and returns both tokens', async () => {
    configureTestApi()
    const { fetchMock, bodies } = recordingFetch(() =>
      jsonResponse(201, { token: 'access', refreshToken: 'refresh' }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const pair = await signUpMobile({
      name: 'Ana',
      email: 'a@b.com',
      password: 'secret123',
    })

    expect(pair).toEqual({ token: 'access', refreshToken: 'refresh' })
    const request = fetchMock.mock.calls[0][0]
    expect(new URL(request.url).pathname).toBe('/users')
    expect(bodies[0]).toEqual({
      name: 'Ana',
      email: 'a@b.com',
      password: 'secret123',
      client: 'mobile',
    })
  })

  it('refreshMobileSession posts the token in the body', async () => {
    const { fetchMock, bodies } = recordingFetch(() =>
      jsonResponse(201, { token: 'new-access', refreshToken: 'new-refresh' }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const pair = await refreshMobileSession(BASE_URL, 'old-refresh')

    expect(pair).toEqual({ token: 'new-access', refreshToken: 'new-refresh' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const request = fetchMock.mock.calls[0][0]
    expect(request.method).toBe('POST')
    expect(request.url).toBe(`${BASE_URL}/mobile/sessions/refresh`)
    expect(request.headers.get('authorization')).toBeNull()
    expect(bodies[0]).toEqual({ refreshToken: 'old-refresh' })
  })

  it('refreshMobileSession raises the HTTPError when the token is refused', async () => {
    const fetchMock = vi.fn(async (_input: Request) => jsonResponse(401, {}))
    vi.stubGlobal('fetch', fetchMock)

    const error = await refreshMobileSession(BASE_URL, 'reused').catch(
      (caught: unknown) => caught,
    )

    expect(error).toBeInstanceOf(HTTPError)
    // A refused refresh must not be retried: the token is already dead.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['without refreshToken', { token: 'new-access' }],
    ['with an empty token', { token: '', refreshToken: 'new-refresh' }],
    [
      'with a non-string refreshToken',
      { token: 'new-access', refreshToken: 1 },
    ],
  ])('refreshMobileSession rejects tokens %s', async (_case, body) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: Request) => jsonResponse(201, body)),
    )

    await expect(refreshMobileSession(BASE_URL, 'old-refresh')).rejects.toThrow(
      'Invalid session tokens from API',
    )
  })

  it('signInMobile rejects tokens without refreshToken', async () => {
    configureTestApi()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: Request) => jsonResponse(201, { token: 'access' })),
    )

    await expect(
      signInMobile({ email: 'a@b.com', password: 'secret' }),
    ).rejects.toThrow('Invalid session tokens from API')
  })

  it('signUpMobile rejects tokens without token', async () => {
    configureTestApi()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: Request) =>
        jsonResponse(201, { refreshToken: 'refresh' }),
      ),
    )

    await expect(
      signUpMobile({ name: 'Ana', email: 'a@b.com', password: 'secret123' }),
    ).rejects.toThrow('Invalid session tokens from API')
  })

  it('logoutMobile posts the refresh token in the body', async () => {
    configureTestApi()
    const { fetchMock, bodies } = recordingFetch(
      () => new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await logoutMobile('refresh')

    const request = fetchMock.mock.calls[0][0]
    expect(new URL(request.url).pathname).toBe('/mobile/sessions/logout')
    expect(bodies[0]).toEqual({ refreshToken: 'refresh' })
  })
})
