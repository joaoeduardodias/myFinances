import { fireEvent, screen, waitFor } from 'expo-router/testing-library'
import {
  createMemoryStore,
  jsonResponse,
  renderAuthApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'
import { REFRESH_TOKEN_KEY } from './session'

afterEach(restoreFetch)

async function fillAndSubmit(email: string, password: string) {
  await fireEvent.changeText(await screen.findByLabelText('E-mail'), email)
  await fireEvent.changeText(screen.getByLabelText('Senha'), password)
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }))
}

describe('LoginScreen', () => {
  it('signs in and opens the tabs', async () => {
    const { calls } = withFetch(() =>
      jsonResponse(201, { token: 'access-1', refreshToken: 'refresh-1' }),
    )
    const { store, values } = createMemoryStore()
    const app = await renderAuthApp(store)

    await fillAndSubmit(' joao@example.com ', 'secret')

    expect(await screen.findByText('Tela inicial')).toBeOnTheScreen()
    expect(app.getPathname()).toBe('/')
    expect(calls).toEqual([
      {
        path: '/sessions/password',
        body: {
          email: 'joao@example.com',
          password: 'secret',
          client: 'mobile',
        },
      },
    ])
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-1')
    expect(app.session.getAccessToken()).toBe('access-1')
  })

  it('shows "E-mail ou senha incorretos." from the API', async () => {
    withFetch(() =>
      jsonResponse(401, { message: 'E-mail ou senha incorretos.' }),
    )
    const { store, values } = createMemoryStore()
    const app = await renderAuthApp(store)

    await fillAndSubmit('joao@example.com', 'wrong')

    expect(
      await screen.findByText('E-mail ou senha incorretos.'),
    ).toBeOnTheScreen()
    expect(app.getPathname()).toBe('/login')
    expect(values.size).toBe(0)
  })

  it('shows field errors for an invalid email and an empty password', async () => {
    const { calls } = withFetch(() => jsonResponse(500, {}))
    const { store } = createMemoryStore()
    await renderAuthApp(store)

    await fillAndSubmit('not-an-email', '')

    expect(
      await screen.findByText('Informe um e-mail válido.'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Informe a senha.')).toBeOnTheScreen()
    expect(calls).toHaveLength(0)
  })

  it('exposes the field error through the input hint', async () => {
    withFetch(() => jsonResponse(500, {}))
    const { store } = createMemoryStore()
    await renderAuthApp(store)

    await fillAndSubmit('not-an-email', 'secret')

    await screen.findByText('Informe um e-mail válido.')
    const emailInput = screen.getByLabelText('E-mail')
    expect(emailInput.props.accessibilityHint).toBe('Informe um e-mail válido.')
    // `aria-invalid` has no effect on React Native.
    expect(emailInput.props['aria-invalid']).toBeUndefined()
  })

  it('disables the button while signing in', async () => {
    // The API answers only after the test looked at the screen mid-request:
    // awaiting the press would wait for the whole submit to finish.
    let busyButtonDuringRequest: ReturnType<typeof screen.queryByRole> = null
    let wasDisabledDuringRequest = false
    const { calls } = withFetch(async () => {
      busyButtonDuringRequest = screen.queryByRole('button', {
        name: 'Entrando…',
      })
      wasDisabledDuringRequest =
        busyButtonDuringRequest?.props.accessibilityState?.disabled === true
      return jsonResponse(201, { token: 'access-1', refreshToken: 'refresh-1' })
    })
    const { store } = createMemoryStore()
    await renderAuthApp(store)

    await fillAndSubmit('joao@example.com', 'secret')

    expect(busyButtonDuringRequest).not.toBeNull()
    expect(wasDisabledDuringRequest).toBe(true)
    expect(calls).toHaveLength(1)
    expect(await screen.findByText('Tela inicial')).toBeOnTheScreen()
  })

  it('opens the register screen from the link', async () => {
    withFetch(() => jsonResponse(500, {}))
    const { store } = createMemoryStore()
    const app = await renderAuthApp(store)

    await fireEvent.press(
      await screen.findByRole('link', { name: 'Criar conta' }),
    )

    await waitFor(() => expect(app.getPathname()).toBe('/register'))
  })
})
