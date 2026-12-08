import { getApi } from './client'

export interface Profile {
  id: string
  name: string
  email: string
}

interface Credentials {
  email: string
  password: string
}

export function signInWithPassword(credentials: Credentials) {
  return getApi()
    .post('sessions/password', { json: credentials })
    .json<{ token: string }>()
}

export async function createUser(data: Credentials & { name: string }) {
  await getApi().post('users', { json: data })
}

export function getProfile() {
  return getApi().get('profile').json<{ user: Profile }>()
}

// O refresh token vai sozinho, no cookie `httpOnly` da API.
export async function logout() {
  await getApi().post('sessions/logout')
}
