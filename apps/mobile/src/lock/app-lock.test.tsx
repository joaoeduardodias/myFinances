import AsyncStorage from '@react-native-async-storage/async-storage'
import * as LocalAuthentication from 'expo-local-authentication'
import { act, fireEvent, screen } from 'expo-router/testing-library'
import { AppState, type AppStateStatus } from 'react-native'
import { REFRESH_TOKEN_KEY } from '@/auth/session'
import {
  createMemoryStore,
  jsonResponse,
  renderAuthApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'
import { APP_LOCK_STORAGE_KEY } from './app-lock'

const authenticate = jest.mocked(LocalAuthentication.authenticateAsync)

let appStateHandlers: ((state: AppStateStatus) => void)[] = []

beforeEach(async () => {
  await AsyncStorage.clear()
  authenticate.mockReset()
  authenticate.mockResolvedValue({ success: true })
  appStateHandlers = []
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((type, handler) => {
      if (type === 'change') appStateHandlers.push(handler)
      return { remove: () => {} }
    })
})

afterEach(() => {
  restoreFetch()
  jest.restoreAllMocks()
})

function handle(path: string) {
  if (path.endsWith('/mobile/sessions/refresh')) {
    return jsonResponse(201, { token: 'access', refreshToken: 'refresh-2' })
  }
  if (path.endsWith('/mobile/sessions/logout'))
    return new Response(null, { status: 204 })
  return jsonResponse(404, {})
}

async function openSignedIn() {
  withFetch(handle)
  const memory = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
  await renderAuthApp(memory.store, '/')
  return memory
}

async function goAway(now: number) {
  jest.spyOn(Date, 'now').mockReturnValue(now)
  await act(async () => {
    for (const handler of appStateHandlers) handler('background')
  })
}

async function comeBack(now: number) {
  jest.spyOn(Date, 'now').mockReturnValue(now)
  await act(async () => {
    for (const handler of appStateHandlers) handler('active')
  })
}

describe('app lock', () => {
  it('opens the app without the lock screen when the option is off', async () => {
    await openSignedIn()

    expect(await screen.findByText('Tela inicial')).toBeOnTheScreen()
    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
    expect(authenticate).not.toHaveBeenCalled()
  })

  it('unlocks on open when the device authentication succeeds', async () => {
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    await openSignedIn()

    expect(await screen.findByText('Tela inicial')).toBeOnTheScreen()
    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
    expect(authenticate).toHaveBeenCalledTimes(1)
    expect(authenticate).toHaveBeenCalledWith(
      expect.objectContaining({
        promptMessage: 'Desbloquear o FINORA',
        cancelLabel: 'Cancelar',
      }),
    )
  })

  it('stays locked with an unlock button when authentication is cancelled', async () => {
    authenticate.mockResolvedValueOnce({ success: false, error: 'user_cancel' })
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    await openSignedIn()

    expect(await screen.findByText('FINORA bloqueado')).toBeOnTheScreen()
    const unlockButton = await screen.findByRole('button', {
      name: 'Desbloquear',
    })
    expect(authenticate).toHaveBeenCalledTimes(1)

    await fireEvent.press(unlockButton)

    expect(authenticate).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
  })

  it('opens a single prompt on a double tap of the unlock button', async () => {
    authenticate.mockResolvedValueOnce({ success: false, error: 'user_cancel' })
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    await openSignedIn()
    const unlockButton = await screen.findByRole('button', {
      name: 'Desbloquear',
    })
    let finish: (result: { success: true }) => void = () => {}
    authenticate.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    )

    await fireEvent.press(unlockButton)
    await fireEvent.press(unlockButton)
    await act(async () => finish({ success: true }))

    expect(authenticate).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
  })

  it('signs out from the lock screen', async () => {
    authenticate.mockResolvedValueOnce({ success: false, error: 'user_cancel' })
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    const { values } = await openSignedIn()

    await fireEvent.press(await screen.findByRole('button', { name: 'Sair' }))

    expect(await screen.findByText('Começar agora')).toBeOnTheScreen()
    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
  })

  it('locks again after three minutes in the background', async () => {
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    await openSignedIn()
    await screen.findByText('Tela inicial')
    expect(authenticate).toHaveBeenCalledTimes(1)
    authenticate.mockResolvedValueOnce({ success: false, error: 'user_cancel' })

    await goAway(1_000_000)
    await comeBack(1_180_000)

    expect(await screen.findByText('FINORA bloqueado')).toBeOnTheScreen()
    expect(authenticate).toHaveBeenCalledTimes(2)
  })

  it('does not lock after a short trip to the background', async () => {
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    await openSignedIn()
    await screen.findByText('Tela inicial')

    await goAway(1_000_000)
    await comeBack(1_060_000)

    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
    expect(authenticate).toHaveBeenCalledTimes(1)
  })

  it('ignores the return from the system prompt', async () => {
    let finish: (result: { success: true }) => void = () => {}
    authenticate.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    )
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    await openSignedIn()
    await screen.findByText('FINORA bloqueado')

    // iOS sends the app away while the prompt is open; "active" may only
    // arrive after the unlock has resolved.
    await goAway(1_000_000)
    await act(async () => finish({ success: true }))
    await comeBack(1_300_000)

    expect(authenticate).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
  })

  it('does not lock without a session', async () => {
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    withFetch(handle)
    const { store } = createMemoryStore()
    await renderAuthApp(store, '/')

    expect(await screen.findByText('Começar agora')).toBeOnTheScreen()
    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
    expect(authenticate).not.toHaveBeenCalled()
  })

  it('draws the lock screen in its own modal, above any open sheet', async () => {
    authenticate.mockResolvedValueOnce({ success: false, error: 'user_cancel' })
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    await openSignedIn()
    await screen.findByText('FINORA bloqueado')

    const cover = screen.getByTestId('app-lock-cover')
    expect(cover.type).toBe('Modal')
    expect(cover.props.visible).toBe(true)
  })

  it('covers the app without asking while it is away', async () => {
    await AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')
    await openSignedIn()
    await screen.findByText('Tela inicial')
    expect(screen.queryByTestId('app-lock-cover')).not.toBeOnTheScreen()

    await act(async () => {
      for (const handler of appStateHandlers) handler('inactive')
    })

    expect(screen.getByTestId('app-lock-cover')).toBeOnTheScreen()
    expect(screen.queryByText('FINORA bloqueado')).not.toBeOnTheScreen()
    expect(authenticate).toHaveBeenCalledTimes(1)

    await goAway(1_000_000)
    await comeBack(1_060_000)

    expect(screen.queryByTestId('app-lock-cover')).not.toBeOnTheScreen()
    expect(authenticate).toHaveBeenCalledTimes(1)
  })

  it('does not cover the app when the option is off', async () => {
    await openSignedIn()
    await screen.findByText('Tela inicial')

    await goAway(1_000_000)

    expect(screen.queryByTestId('app-lock-cover')).not.toBeOnTheScreen()
  })
})
