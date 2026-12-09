import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'

import { AuthProvider } from '@/auth/auth-context'
import { HideValuesProvider } from '@/components/hide-values'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { queryClient } from '@/lib/react-query'

import { router } from './router'

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <HideValuesProvider>
            <RouterProvider router={router} />
            <Toaster />
          </HideValuesProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
