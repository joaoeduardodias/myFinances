import { configureApi, createApiClient } from '@myfinances/core/http/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react-native'
import type { ReactElement } from 'react'

import { HideValuesProvider } from '@/components/hide-values'
import { ThemeProvider } from '@/theme/theme-provider'

import { TEST_API_URL } from './auth-app'

/** Renders one component with the API client, query cache, theme and eye provider, no router. */
export async function renderWithApi(ui: ReactElement) {
  configureApi(
    createApiClient({
      baseUrl: TEST_API_URL,
      isRefreshRequest: () => false,
      session: {
        getAccessToken: () => 'access',
        refreshAccessToken: () => Promise.reject(new Error('no refresh')),
        onSessionEnded: () => {},
      },
    }),
  )
  const queryClient = new QueryClient({
    defaultOptions: {
      // gcTime Infinity: the default 5 min timers keep the jest worker alive.
      queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
      mutations: { gcTime: Number.POSITIVE_INFINITY },
    },
  })
  const result = await render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <HideValuesProvider>{ui}</HideValuesProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  )
  return { ...result, queryClient }
}
