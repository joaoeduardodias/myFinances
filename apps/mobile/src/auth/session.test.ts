import { configureApi, createApiClient } from '@myfinances/core/http/client'

import {
  createMemoryStore,
  jsonResponse,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'
import {
  createMobileSession,
  type KeyValueStore,
  REFRESH_TOKEN_KEY,
} from './session'

const BASE_URL = 'http://api.test'
const REFRESH_PATH = '/mobile/sessions/refresh'
const LOGOUT_PATH = '/mobile/sessions/logout'

afterEach(restoreFetch)

describe('createMobileSession', () => {
  it('restore returns false with an empty store', async () => {
    const { calls } = withFetch(() => jsonResponse(500, {}))
    const { store } = createMemoryStore()
    const session = createMobileSession(store, BASE_URL)

    await expect(session.restore()).resolves.toBe(false)
    expect(calls).toHaveLength(0)
    expect(session.getAccessToken()).toBeUndefined()
  })

  it('restore rotates and stores the new refresh token', async () => {
    const { calls } = withFetch(() =>
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const session = createMobileSession(store, BASE_URL)

    await expect(session.restore()).resolves.toBe(true)

    expect(calls).toEqual([
      { path: REFRESH_PATH, body: { refreshToken: 'refresh-1' } },
    ])
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-2')
    expect(session.getAccessToken()).toBe('access-2')
  })

  it('restore clears the store when the refresh is refused', async () => {
    withFetch(() => jsonResponse(401, { message: 'Sessão expirada.' }))
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'reused',
    })
    const session = createMobileSession(store, BASE_URL)

    await expect(session.restore()).resolves.toBe(false)

    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
    expect(session.getAccessToken()).toBeUndefined()
  })

  it('restore keeps the store and throws when the API is unreachable', async () => {
    withFetch(() => {
      throw new TypeError('Network request failed')
    })
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const session = createMobileSession(store, BASE_URL)

    await expect(session.restore()).rejects.toThrow('Network request failed')
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-1')
  })

  it('restore keeps the store and throws when the API answers 5xx', async () => {
    withFetch(() => jsonResponse(503, {}))
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const session = createMobileSession(store, BASE_URL)

    await expect(session.restore()).rejects.toThrow()
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-1')
  })

  it('parallel refreshes call the API once', async () => {
    const { calls } = withFetch(() =>
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    const session = createMobileSession(store, BASE_URL)

    const tokens = await Promise.all([
      session.refreshAccessToken(),
      session.refreshAccessToken(),
      session.restore(),
    ])

    expect(tokens).toEqual(['access-2', 'access-2', true])
    expect(calls.filter((call) => call.path === REFRESH_PATH)).toHaveLength(1)
  })

  it('start keeps the access token in memory and only the refresh token in the store', async () => {
    const { store, values } = createMemoryStore()
    const session = createMobileSession(store, BASE_URL)

    await session.start({ token: 'access-1', refreshToken: 'refresh-1' })

    expect(session.getAccessToken()).toBe('access-1')
    expect([...values.entries()]).toEqual([[REFRESH_TOKEN_KEY, 'refresh-1']])
  })

  it('end revokes on the API and clears the store', async () => {
    const { calls } = withFetch(() => new Response(null, { status: 204 }))
    const { store, values } = createMemoryStore()
    const session = createMobileSession(store, BASE_URL)
    configureApi(
      createApiClient({
        baseUrl: BASE_URL,
        isRefreshRequest: (url) => url.pathname.endsWith(REFRESH_PATH),
        session,
      }),
    )
    await session.start({ token: 'access-1', refreshToken: 'refresh-1' })

    await session.end()

    expect(calls).toEqual([
      { path: LOGOUT_PATH, body: { refreshToken: 'refresh-1' } },
    ])
    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
    expect(session.getAccessToken()).toBeUndefined()
  })

  it('end clears the store even when the API cannot be reached', async () => {
    withFetch(() => {
      throw new TypeError('Network request failed')
    })
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const { store, values } = createMemoryStore()
    const session = createMobileSession(store, BASE_URL)
    configureApi(
      createApiClient({
        baseUrl: BASE_URL,
        isRefreshRequest: (url) => url.pathname.endsWith(REFRESH_PATH),
        session,
      }),
    )
    await session.start({ token: 'access-1', refreshToken: 'refresh-1' })

    await session.end()

    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('end waits for an in-flight refresh and revokes the rotated token', async () => {
    const refreshResponse = deferred<Response>()
    const { calls } = withFetch((path) =>
      path === REFRESH_PATH
        ? refreshResponse.promise
        : new Response(null, { status: 204 }),
    )
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const session = configuredSession(store)

    const refreshing = session.refreshAccessToken().catch(() => undefined)
    await waitForMicrotasks()
    const ending = session.end()
    refreshResponse.resolve(
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )
    await ending
    await refreshing

    expect(calls.filter((call) => call.path === LOGOUT_PATH)).toEqual([
      { path: LOGOUT_PATH, body: { refreshToken: 'refresh-2' } },
    ])
    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
    expect(session.getAccessToken()).toBeUndefined()
  })

  it('a refresh started while signing out does not store its tokens', async () => {
    const refreshResponse = deferred<Response>()
    const logoutResponse = deferred<Response>()
    let logouts = 0
    const { calls } = withFetch((path) => {
      if (path === REFRESH_PATH) return refreshResponse.promise
      logouts += 1
      return logouts === 1
        ? logoutResponse.promise
        : new Response(null, { status: 204 })
    })
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const session = configuredSession(store)

    const ending = session.end()
    await waitForMicrotasks()
    const refreshing = session.refreshAccessToken()
    await waitForMicrotasks()
    refreshResponse.resolve(
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )
    await expect(refreshing).rejects.toThrow('Session ended during refresh')
    logoutResponse.resolve(new Response(null, { status: 204 }))
    await ending

    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
    expect(session.getAccessToken()).toBeUndefined()
    expect(
      calls
        .filter((call) => call.path === LOGOUT_PATH)
        .map((call) => call.body),
    ).toEqual([{ refreshToken: 'refresh-1' }, { refreshToken: 'refresh-2' }])
  })

  it('a refresh started while signing out and resolved after it does not store its tokens', async () => {
    const refreshResponse = deferred<Response>()
    const logoutResponse = deferred<Response>()
    let logouts = 0
    withFetch((path) => {
      if (path === REFRESH_PATH) return refreshResponse.promise
      logouts += 1
      return logouts === 1
        ? logoutResponse.promise
        : new Response(null, { status: 204 })
    })
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const session = configuredSession(store)

    const ending = session.end()
    await waitForMicrotasks()
    const refreshing = session.refreshAccessToken()
    refreshing.catch(() => undefined)
    await waitForMicrotasks()
    logoutResponse.resolve(new Response(null, { status: 204 }))
    await ending
    refreshResponse.resolve(
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )

    await expect(refreshing).rejects.toThrow('Session ended during refresh')
    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
    expect(session.getAccessToken()).toBeUndefined()
  })

  it('a failed store write during rotation keeps the access token and rejects restore', async () => {
    withFetch(() =>
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const failingStore: KeyValueStore = {
      ...store,
      set: async () => {
        throw new Error('Keychain unavailable')
      },
    }
    const session = createMobileSession(failingStore, BASE_URL)

    await expect(session.restore()).rejects.toThrow('Keychain unavailable')
    expect(session.getAccessToken()).toBeUndefined()
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-1')
  })

  it('restore rejects API tokens without a refresh token and stores nothing', async () => {
    withFetch(() => jsonResponse(201, { token: 'access-2' }))
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const session = createMobileSession(store, BASE_URL)

    await expect(session.restore()).rejects.toThrow(
      'Invalid session tokens from API',
    )
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-1')
    expect(session.getAccessToken()).toBeUndefined()
  })

  it('onSessionEnded clears the store and notifies listeners', async () => {
    const { store, values } = createMemoryStore()
    const session = createMobileSession(store, BASE_URL)
    const listener = jest.fn()
    session.onEnd(listener)
    await session.start({ token: 'access-1', refreshToken: 'refresh-1' })

    session.onSessionEnded()

    await waitForMicrotasks()
    expect(listener).toHaveBeenCalledTimes(1)
    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
    expect(session.getAccessToken()).toBeUndefined()
  })
})

function waitForMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

function configuredSession(store: KeyValueStore) {
  const session = createMobileSession(store, BASE_URL)
  configureApi(
    createApiClient({
      baseUrl: BASE_URL,
      isRefreshRequest: (url) => url.pathname.endsWith(REFRESH_PATH),
      session,
    }),
  )
  return session
}
