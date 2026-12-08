import { configureApi, createApiClient } from '@myfinances/core/http/client'
import { renderRouter } from 'expo-router/testing-library'
import { Text } from 'react-native'
import { AuthProvider } from '@/auth/auth-provider'
import {
  createMobileSession,
  type KeyValueStore,
  type MobileSession,
} from '@/auth/session'
import { SessionStack } from '@/auth/session-stack'
import AuthLayout from '../../app/(auth)/_layout'
import LoginRoute from '../../app/(auth)/login'
import RegisterRoute from '../../app/(auth)/register'

export const TEST_API_URL = 'http://api.test'

export function createMemoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  const store: KeyValueStore = {
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => {
      values.set(key, value)
    },
    delete: async (key) => {
      values.delete(key)
    },
  }
  return { store, values }
}

export function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

export interface RecordedCall {
  path: string
  body: unknown
}

type FetchHandler = (path: string) => Response | Promise<Response>

/**
 * Replaces the network for one test. Each call is recorded with its JSON
 * body, read while handling it because ky consumes the request afterwards.
 * Returns a setter so a test can change the API's answer midway.
 */
export function stubFetch(initialHandler: FetchHandler) {
  let handler = initialHandler
  const calls: RecordedCall[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (input: Request) => {
    const path = new URL(input.url).pathname
    const text = await input.text()
    calls.push({ path, body: text ? JSON.parse(text) : undefined })
    return handler(path)
  }) as typeof fetch
  return {
    calls,
    setHandler: (next: FetchHandler) => {
      handler = next
    },
    restore: () => {
      globalThis.fetch = original
    },
  }
}

let activeStub: ReturnType<typeof stubFetch> | undefined

/** `stubFetch` undone by `restoreFetch`, for tests that call it in `afterEach`. */
export function withFetch(handler: FetchHandler) {
  activeStub = stubFetch(handler)
  return activeStub
}

export function restoreFetch() {
  activeStub?.restore()
  activeStub = undefined
}

function HomeStub() {
  return <Text>Tela inicial</Text>
}

/** The real app shell (provider + gated stack) over a test session. */
export function renderAuthApp(
  store: KeyValueStore,
  initialUrl = '/login',
): Promise<
  Awaited<ReturnType<typeof renderRouter>> & { session: MobileSession }
> {
  const session = createMobileSession(store, TEST_API_URL)
  configureApi(
    createApiClient({
      baseUrl: TEST_API_URL,
      isRefreshRequest: (url) =>
        url.pathname.endsWith('/mobile/sessions/refresh'),
      session,
    }),
  )

  function TestRoot() {
    return (
      <AuthProvider session={session}>
        <SessionStack />
      </AuthProvider>
    )
  }

  return renderRouter(
    {
      _layout: TestRoot,
      index: HomeStub,
      '(auth)/_layout': AuthLayout,
      '(auth)/login': LoginRoute,
      '(auth)/register': RegisterRoute,
    },
    { initialUrl },
  ).then((result) => Object.assign(result, { session }))
}
