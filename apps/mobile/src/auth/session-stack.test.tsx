import { fireEvent, screen } from 'expo-router/testing-library'
import {
  createMemoryStore,
  jsonResponse,
  renderAuthApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'
import { REFRESH_TOKEN_KEY } from './session'

afterEach(restoreFetch)

describe('SessionStack', () => {
  it('opens the welcome screen without a stored session', async () => {
    withFetch(() => jsonResponse(500, {}))
    const { store } = createMemoryStore()
    const app = await renderAuthApp(store, '/')

    expect(await screen.findByText('Começar agora')).toBeOnTheScreen()
    expect(app.getPathname()).toBe('/welcome')
  })

  it('restores the stored session and opens the app', async () => {
    withFetch(() =>
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const app = await renderAuthApp(store, '/')

    expect(await screen.findByText('Tela inicial')).toBeOnTheScreen()
    expect(app.getPathname()).toBe('/')
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-2')
  })

  it('opens the welcome screen when the stored session was refused', async () => {
    withFetch(() => jsonResponse(401, {}))
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'revoked',
    })
    await renderAuthApp(store, '/')

    expect(await screen.findByText('Começar agora')).toBeOnTheScreen()
    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
  })

  it('shows an error and keeps the stored session when the API is unreachable', async () => {
    const stub = withFetch(() => {
      throw new TypeError('Network request failed')
    })
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    await renderAuthApp(store, '/')

    expect(
      await screen.findByText('Não foi possível conectar ao servidor.'),
    ).toBeOnTheScreen()
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-1')
    expect(screen.queryByLabelText('E-mail')).toBeNull()

    stub.setHandler(() =>
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar de novo' }),
    )

    expect(await screen.findByText('Tela inicial')).toBeOnTheScreen()
    warn.mockRestore()
  })

  it('returns to the welcome screen when the API ends the session mid-use', async () => {
    withFetch(() =>
      jsonResponse(201, { token: 'access-2', refreshToken: 'refresh-2' }),
    )
    const { store, values } = createMemoryStore({
      [REFRESH_TOKEN_KEY]: 'refresh-1',
    })
    const app = await renderAuthApp(store, '/')
    expect(await screen.findByText('Tela inicial')).toBeOnTheScreen()

    app.session.onSessionEnded()

    expect(await screen.findByText('Começar agora')).toBeOnTheScreen()
    expect(values.has(REFRESH_TOKEN_KEY)).toBe(false)
  })
})
