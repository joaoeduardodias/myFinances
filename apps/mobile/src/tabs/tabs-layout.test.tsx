import { isHiddenFromAccessibility, screen } from 'expo-router/testing-library'
import { REFRESH_TOKEN_KEY } from '@/auth/session'
import {
  createMemoryStore,
  jsonResponse,
  renderTabsApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'

afterEach(restoreFetch)

const TABS = [
  ['index', 'Início'],
  ['statement', 'Extrato'],
  ['advisor', 'Consultor'],
  ['goals', 'Metas'],
  ['profile', 'Perfil'],
] as const

async function renderSignedInTabs() {
  withFetch((path) =>
    path.endsWith('/mobile/sessions/refresh')
      ? jsonResponse(201, { token: 'a', refreshToken: 'r2' })
      : jsonResponse(200, { banks: { totalCents: 0, groups: [] } }),
  )
  const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'r1' })
  await renderTabsApp(store, '/')
  await screen.findByRole('button', { name: /^Início/ })
}

describe('TabsLayout', () => {
  it.each(TABS)('the %s tab shows a decorative icon', async (route) => {
    await renderSignedInTabs()

    const icons = screen.getAllByTestId(`tab-icon-${route}`, {
      includeHiddenElements: true,
    })

    expect(icons.length).toBeGreaterThan(0)
    for (const icon of icons) {
      expect(isHiddenFromAccessibility(icon)).toBe(true)
    }
  })

  it.each(TABS)(
    'the %s tab keeps its label as the accessible name',
    async (_route, name) => {
      await renderSignedInTabs()

      // `getByRole` also fails when the icon makes the name match twice.
      expect(
        screen.getByRole('button', { name: new RegExp(`^${name}`) }),
      ).toBeOnTheScreen()
    },
  )
})
