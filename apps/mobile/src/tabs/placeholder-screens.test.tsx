import { screen } from 'expo-router/testing-library'
import { REFRESH_TOKEN_KEY } from '@/auth/session'
import {
  createMemoryStore,
  jsonResponse,
  renderTabsApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'

afterEach(restoreFetch)

describe('Placeholder tabs', () => {
  it.each([
    ['/statement', 'O Extrato novo chega na parte 2.'],
    ['/advisor', 'O Consultor chega na parte 3.'],
    ['/goals', 'As Metas chegam na parte 6.'],
  ])('%s shows its empty state', async (url, text) => {
    withFetch((path) =>
      path.endsWith('/mobile/sessions/refresh')
        ? jsonResponse(201, { token: 'a', refreshToken: 'r2' })
        : jsonResponse(200, { banks: { totalCents: 0, groups: [] } }),
    )
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'r1' })
    await renderTabsApp(store, url)

    expect(await screen.findByText(text)).toBeOnTheScreen()
  })

  it('lists the five tabs', async () => {
    withFetch((path) =>
      path.endsWith('/mobile/sessions/refresh')
        ? jsonResponse(201, { token: 'a', refreshToken: 'r2' })
        : jsonResponse(200, { banks: { totalCents: 0, groups: [] } }),
    )
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'r1' })
    await renderTabsApp(store, '/')

    for (const name of ['Início', 'Extrato', 'Consultor', 'Metas', 'Perfil']) {
      expect(
        await screen.findByRole('button', { name: new RegExp(`^${name}`) }),
      ).toBeOnTheScreen()
    }
  })
})
