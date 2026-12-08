import { act, fireEvent } from '@testing-library/react-native'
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

const dashboard = {
  banks: {
    totalCents: 150050,
    groups: [
      {
        key: 'nubank',
        kind: 'BANK',
        name: 'Nubank',
        logoUrl: null,
        balanceCents: 150050,
        accounts: [
          {
            id: 'a1',
            name: 'Conta corrente',
            number: null,
            balanceCents: 100000,
          },
          { id: 'a2', name: 'Caixinha', number: null, balanceCents: 50050 },
        ],
      },
    ],
  },
}

function handle(path: string, dashboardResponse: () => Response) {
  if (path.endsWith('/mobile/sessions/refresh')) {
    return jsonResponse(201, { token: 'access', refreshToken: 'refresh-2' })
  }
  return dashboardResponse()
}

function signedInStore() {
  return createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' }).store
}

describe('Home tab', () => {
  it('shows each account balance from the dashboard', async () => {
    withFetch((path) => handle(path, () => jsonResponse(200, dashboard)))
    await renderTabsApp(signedInStore())

    expect(await screen.findByText('Nubank')).toBeOnTheScreen()
    expect(screen.getByText('Conta corrente')).toBeOnTheScreen()
    expect(screen.getByText('Caixinha')).toBeOnTheScreen()
    expect(screen.getAllByText(/1\.000,00/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/500,50/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/1\.500,50/).length).toBeGreaterThan(0)
  })

  it('shows the loading state first', async () => {
    withFetch((path) => handle(path, () => jsonResponse(200, dashboard)))
    await renderTabsApp(signedInStore())

    expect(await screen.findByText('Carregando suas contas…')).toBeOnTheScreen()
    expect(await screen.findByText('Nubank')).toBeOnTheScreen()
  })

  it('shows the error state and retries', async () => {
    const stub = withFetch((path) =>
      handle(path, () => jsonResponse(500, { message: 'boom' })),
    )
    await renderTabsApp(signedInStore())

    expect(
      await screen.findByText('Não foi possível carregar suas contas.'),
    ).toBeOnTheScreen()

    stub.setHandler((path) => handle(path, () => jsonResponse(200, dashboard)))
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar de novo' }),
    )

    expect(await screen.findByText('Nubank')).toBeOnTheScreen()
  })

  it('shows the empty state without accounts', async () => {
    withFetch((path) =>
      handle(path, () =>
        jsonResponse(200, { banks: { totalCents: 0, groups: [] } }),
      ),
    )
    await renderTabsApp(signedInStore())

    expect(
      await screen.findByText('Nenhuma conta conectada ainda.'),
    ).toBeOnTheScreen()
  })
  it('forgets the cached data when the API ends the session', async () => {
    const stub = withFetch((path) =>
      handle(path, () => jsonResponse(200, dashboard)),
    )
    const app = await renderTabsApp(signedInStore())
    expect(await screen.findByText('Nubank')).toBeOnTheScreen()

    stub.setHandler(() => jsonResponse(401, { message: 'Sessão expirada.' }))
    await act(() => app.queryClient.refetchQueries({ queryKey: ['dashboard'] }))

    expect(await screen.findByLabelText('E-mail')).toBeOnTheScreen()
    expect(app.queryClient.getQueryCache().getAll()).toEqual([])
  })
})
