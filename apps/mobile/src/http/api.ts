import { configureApi, createApiClient } from '@myfinances/core/http/client'
import * as SecureStore from 'expo-secure-store'

import { createMobileSession, type KeyValueStore } from '@/auth/session'

// Sem barra no fim: a renovação monta a URL à mão, fora do `prefixUrl` do ky.
const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3333'
).replace(/\/+$/, '')

const secureStore: KeyValueStore = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  delete: (key) => SecureStore.deleteItemAsync(key),
}

export const session = createMobileSession(secureStore, API_URL)

export const api = createApiClient({
  baseUrl: API_URL,
  isRefreshRequest: (url) => url.pathname.endsWith('/mobile/sessions/refresh'),
  session,
})

configureApi(api)
