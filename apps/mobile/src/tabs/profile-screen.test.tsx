import { EMPTY_ONBOARDING_ANSWERS } from '@myfinances/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen } from 'expo-router/testing-library'
import { REFRESH_TOKEN_KEY } from '@/auth/session'
import {
  createMemoryStore,
  jsonResponse,
  renderTabsApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'
import { THEME_STORAGE_KEY } from '@/theme/theme-provider'

afterEach(restoreFetch)

function handle(path: string) {
  if (path.endsWith('/mobile/sessions/refresh')) {
    return jsonResponse(201, { token: 'access', refreshToken: 'refresh-2' })
  }
  if (path.endsWith('/mobile/sessions/logout'))
    return new Response(null, { status: 204 })
  if (path.endsWith('/profile')) {
    return jsonResponse(200, {
      user: { id: 'u1', name: 'João Dias', email: 'joao@example.com' },
    })
  }
  if (path.endsWith('/profile/answers')) {
    return jsonResponse(200, {
      answers: EMPTY_ONBOARDING_ANSWERS,
      completedAt: '2026-10-01T12:00:00.000Z',
      dismissedAt: null,
      reserve: {
        targetMonths: 6,
        reasons: ['DEFAULT'],
        savedCents: 0,
        essentialMedianCents: 0,
        targetCents: null,
        estimated: false,
      },
    })
  }
  if (path.endsWith('/connections')) {
    return jsonResponse(200, { connections: [] })
  }
  return jsonResponse(200, {
    noIncomeConfigured: false,
    cardsMissingCycle: [],
    banks: { totalCents: 0, groups: [] },
    cards: { totalCents: 0, limitCents: null, limitUsedCents: 0, items: [] },
  })
}

describe('Profile tab', () => {
  it('switches the theme', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(await screen.findByRole('radio', { name: 'Claro' }))

    expect(screen.getByRole('radio', { name: 'Claro' })).toBeChecked()
    expect(await AsyncStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })

  it('reopens the onboarding answers', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    expect(
      await screen.findByText(
        'Renda, família e prioridade: ajustam a reserva e o consultor',
      ),
    ).toBeTruthy()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Suas respostas' }),
    )

    expect(screen).toHavePathname('/onboarding')
  })

  it('opens the connections screen', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Conexões' }),
    )

    expect(screen).toHavePathname('/connections')
  })

  it('opens the cards screen', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Cartões' }),
    )

    expect(screen).toHavePathname('/cards')
  })

  it('opens the recurring screen', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Recorrentes' }),
    )

    expect(screen).toHavePathname('/recurring')
  })

  it('opens the payslips screen', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Holerites' }),
    )

    expect(screen).toHavePathname('/payslips')
  })

  it('opens the holdings screen', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Patrimônio e dívidas' }),
    )

    expect(screen).toHavePathname('/holdings')
  })

  it('opens the planning screen', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Planejamento' }),
    )

    expect(screen).toHavePathname('/planning')
  })

  it('opens the report screen', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Relatório do mês' }),
    )

    expect(screen).toHavePathname('/report')
  })

  it('signs out and returns to the welcome screen', async () => {
    const stub = withFetch(handle)
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    await renderTabsApp(store, '/profile')

    await fireEvent.press(await screen.findByRole('button', { name: 'Sair' }))

    expect(await screen.findByText('Começar agora')).toBeOnTheScreen()
    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
    expect(
      stub.calls.some((c) => c.path.endsWith('/mobile/sessions/logout')),
    ).toBe(true)
  })
  it('forgets the cached data of the user who signed out', async () => {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    const app = await renderTabsApp(store, '/')
    expect(
      await screen.findByText('Nenhuma conta conectada ainda.'),
    ).toBeOnTheScreen()
    expect(app.queryClient.getQueryData(['dashboard'])).toBeDefined()

    await fireEvent.press(screen.getByRole('button', { name: /^Perfil/ }))
    await fireEvent.press(await screen.findByRole('button', { name: 'Sair' }))

    expect(await screen.findByText('Começar agora')).toBeOnTheScreen()
    expect(app.queryClient.getQueryCache().getAll()).toEqual([])
  })
})
