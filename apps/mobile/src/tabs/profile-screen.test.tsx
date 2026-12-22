import { EMPTY_ONBOARDING_ANSWERS } from '@myfinances/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as LocalAuthentication from 'expo-local-authentication'
import { fireEvent, screen } from 'expo-router/testing-library'
import { REFRESH_TOKEN_KEY } from '@/auth/session'
import { APP_LOCK_STORAGE_KEY } from '@/lock/app-lock'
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

describe('Profile tab, lock on open', () => {
  const authenticate = jest.mocked(LocalAuthentication.authenticateAsync)
  const enrolledLevel = jest.mocked(LocalAuthentication.getEnrolledLevelAsync)

  beforeEach(async () => {
    await AsyncStorage.removeItem(APP_LOCK_STORAGE_KEY)
    authenticate.mockReset()
    authenticate.mockResolvedValue({ success: true })
    enrolledLevel.mockReset()
    enrolledLevel.mockResolvedValue(LocalAuthentication.SecurityLevel.SECRET)
  })

  afterEach(() => AsyncStorage.removeItem(APP_LOCK_STORAGE_KEY))

  async function openProfile() {
    withFetch(handle)
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/profile')
    return screen.findByRole('switch', { name: 'Bloquear ao abrir' })
  }

  it('turns the lock on after the device confirms', async () => {
    const toggle = await openProfile()
    expect(toggle).not.toBeChecked()
    expect(
      screen.getByText('Pede a senha do celular ao abrir o app.'),
    ).toBeOnTheScreen()

    await fireEvent(toggle, 'valueChange', true)

    expect(authenticate).toHaveBeenCalledTimes(1)
    expect(
      await screen.findByRole('switch', { name: 'Bloquear ao abrir' }),
    ).toBeChecked()
    expect(await AsyncStorage.getItem(APP_LOCK_STORAGE_KEY)).toBe('true')
  })

  it('keeps the lock off when the confirmation is cancelled', async () => {
    authenticate.mockResolvedValueOnce({ success: false, error: 'user_cancel' })
    const toggle = await openProfile()

    await fireEvent(toggle, 'valueChange', true)

    expect(
      await screen.findByText('Não foi possível confirmar o desbloqueio.'),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('switch', { name: 'Bloquear ao abrir' }),
    ).not.toBeChecked()
    expect(await AsyncStorage.getItem(APP_LOCK_STORAGE_KEY)).not.toBe('true')
  })

  it('turns the lock off without asking', async () => {
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    const toggle = await openProfile()
    expect(toggle).toBeChecked()
    expect(authenticate).toHaveBeenCalledTimes(1)

    await fireEvent(toggle, 'valueChange', false)

    expect(authenticate).toHaveBeenCalledTimes(1)
    expect(
      await screen.findByRole('switch', { name: 'Bloquear ao abrir' }),
    ).not.toBeChecked()
    expect(await AsyncStorage.getItem(APP_LOCK_STORAGE_KEY)).toBe('false')
  })

  it('disables the option on a device without a passcode', async () => {
    enrolledLevel.mockResolvedValue(LocalAuthentication.SecurityLevel.NONE)
    await openProfile()

    expect(
      await screen.findByText(
        'Cadastre uma senha no celular para usar o bloqueio.',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('switch', { name: 'Bloquear ao abrir' }),
    ).toBeDisabled()
  })
})
