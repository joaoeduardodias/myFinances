import { configureApi, createApiClient } from '@myfinances/core/http/client'
import * as SecureStore from 'expo-secure-store'

import { createMobileSession, type KeyValueStore } from '@/auth/session'
import { readApiUrl } from './api-url'

// Expo inlines `EXPO_PUBLIC_*` only for this literal `process.env.NAME` access.
const API_URL = readApiUrl(process.env.EXPO_PUBLIC_API_URL)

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
