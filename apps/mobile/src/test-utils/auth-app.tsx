import { configureApi, createApiClient } from '@myfinances/core/http/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderRouter } from 'expo-router/testing-library'
import type { ComponentType } from 'react'
import { Text } from 'react-native'
import { AuthProvider } from '@/auth/auth-provider'
import {
  createMobileSession,
  type KeyValueStore,
  type MobileSession,
} from '@/auth/session'
import { SessionStack } from '@/auth/session-stack'
import { HideValuesProvider } from '@/components/hide-values'
import { AppLockProvider } from '@/lock/app-lock'
import { ThemeProvider } from '@/theme/theme-provider'
import * as AuthLayout from '../../app/(auth)/_layout'
import LoginRoute from '../../app/(auth)/login'
import RegisterRoute from '../../app/(auth)/register'
import WelcomeRoute from '../../app/(auth)/welcome'
import TabsLayout from '../../app/(tabs)/_layout'
import AdvisorRoute from '../../app/(tabs)/advisor'
import GoalsRoute from '../../app/(tabs)/goals'
import HomeRoute from '../../app/(tabs)/index'
import ProfileRoute from '../../app/(tabs)/profile'
import StatementRoute from '../../app/(tabs)/statement'
import CardDetailRoute from '../../app/card/[id]'
import CardsRoute from '../../app/cards'
import ConnectionsRoute from '../../app/connections'
import GoalDetailRoute from '../../app/goal/[id]'
import GoalNewRoute from '../../app/goal-new'
import HoldingsRoute from '../../app/holdings'
import NotificationsRoute from '../../app/notifications'
import OnboardingRoute from '../../app/onboarding'
import PayslipDetailRoute from '../../app/payslip/[id]'
import PayslipsRoute from '../../app/payslips'
import PlanningRoute from '../../app/planning'
import RecurrenceDetailRoute from '../../app/recurrence/[id]'
import RecurrenceFormRoute from '../../app/recurrence-form'
import RecurringRoute from '../../app/recurring'
import ReportRoute from '../../app/report'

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

type FetchHandler = (
  path: string,
  search: string,
  method: string,
) => Response | Promise<Response>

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
    const url = new URL(input.url)
    const path = url.pathname
    const text = await input.text()
    calls.push({ path, body: text ? JSON.parse(text) : undefined })
    return handler(path, url.search, input.method)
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

function OnboardingStub() {
  return <Text>Boas-vindas</Text>
}

type RouteFiles = Record<string, ComponentType>

const authRoutes = {
  '(auth)/_layout': AuthLayout,
  '(auth)/login': LoginRoute,
  '(auth)/register': RegisterRoute,
  '(auth)/welcome': WelcomeRoute,
}

const tabRoutes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': HomeRoute,
  '(tabs)/statement': StatementRoute,
  '(tabs)/advisor': AdvisorRoute,
  '(tabs)/goals': GoalsRoute,
  '(tabs)/profile': ProfileRoute,
  connections: ConnectionsRoute,
  cards: CardsRoute,
  'card/[id]': CardDetailRoute,
  recurring: RecurringRoute,
  notifications: NotificationsRoute,
  payslips: PayslipsRoute,
  'payslip/[id]': PayslipDetailRoute,
  'recurrence/[id]': RecurrenceDetailRoute,
  'recurrence-form': RecurrenceFormRoute,
  holdings: HoldingsRoute,
  planning: PlanningRoute,
  report: ReportRoute,
  onboarding: OnboardingRoute,
  'goal-new': GoalNewRoute,
  'goal/[id]': GoalDetailRoute,
}

type AppResult = Awaited<ReturnType<typeof renderRouter>> & {
  session: MobileSession
  queryClient: QueryClient
}

function renderApp(
  store: KeyValueStore,
  initialUrl: string,
  routes: RouteFiles,
): Promise<AppResult> {
  const session = createMobileSession(store, TEST_API_URL)
  configureApi(
    createApiClient({
      baseUrl: TEST_API_URL,
      isRefreshRequest: (url) =>
        url.pathname.endsWith('/mobile/sessions/refresh'),
      session,
    }),
  )
  const queryClient = new QueryClient({
    defaultOptions: {
      // gcTime Infinity: the default 5 min timers keep the jest worker alive.
      queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
      mutations: { gcTime: Number.POSITIVE_INFINITY },
    },
  })

  function TestRoot() {
    return (
      <ThemeProvider>
        <HideValuesProvider>
          <QueryClientProvider client={queryClient}>
            <AppLockProvider>
              <AuthProvider session={session}>
                <SessionStack />
              </AuthProvider>
            </AppLockProvider>
          </QueryClientProvider>
        </HideValuesProvider>
      </ThemeProvider>
    )
  }

  return renderRouter(
    { _layout: TestRoot, ...authRoutes, ...routes },
    { initialUrl },
  ).then((result) => Object.assign(result, { session, queryClient }))
}

/** The real app shell (provider + gated stack) with a stub for the signed-in home. */
export function renderAuthApp(
  store: KeyValueStore,
  initialUrl = '/login',
): Promise<AppResult> {
  return renderApp(store, initialUrl, {
    '(tabs)/index': HomeStub,
    onboarding: OnboardingStub,
  })
}

/** The real app shell with the real tabs. */
export function renderTabsApp(
  store: KeyValueStore,
  initialUrl = '/',
): Promise<AppResult> {
  return renderApp(store, initialUrl, tabRoutes)
}
