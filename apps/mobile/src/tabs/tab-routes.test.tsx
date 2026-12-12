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

describe('Tab routes', () => {
  // The Metas placeholder ("As Metas chegam na parte 6.") gave way to the real screen.
  it('the Metas tab opens the goals screen', async () => {
    withFetch((path) => {
      if (path.endsWith('/mobile/sessions/refresh')) {
        return jsonResponse(201, { token: 'a', refreshToken: 'r2' })
      }
      if (path.endsWith('/goals')) {
        return jsonResponse(200, { goals: [], freeSurplusCents: null })
      }
      return jsonResponse(200, { banks: { totalCents: 0, groups: [] } })
    })
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'r1' })
    await renderTabsApp(store, '/goals')

    expect(
      await screen.findByText('Nenhuma meta ainda. Crie a primeira.'),
    ).toBeOnTheScreen()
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
