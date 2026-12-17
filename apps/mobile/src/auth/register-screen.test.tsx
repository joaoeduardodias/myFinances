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

async function fillAndSubmit(name: string, email: string, password: string) {
  await fireEvent.changeText(await screen.findByLabelText('Nome'), name)
  await fireEvent.changeText(screen.getByLabelText('E-mail'), email)
  await fireEvent.changeText(screen.getByLabelText('Senha'), password)
  await fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }))
}

describe('RegisterScreen', () => {
  it('creates the account and opens the onboarding', async () => {
    const { calls } = withFetch(() =>
      jsonResponse(201, { token: 'access-1', refreshToken: 'refresh-1' }),
    )
    const { store, values } = createMemoryStore()
    const app = await renderAuthApp(store, '/register')

    await fillAndSubmit(' João ', 'joao@example.com', 'secret123')

    expect(await screen.findByText('Boas-vindas')).toBeOnTheScreen()
    expect(app.getPathname()).toBe('/onboarding')
    expect(calls).toEqual([
      {
        path: '/users',
        body: {
          name: 'João',
          email: 'joao@example.com',
          password: 'secret123',
          client: 'mobile',
        },
      },
    ])
    expect(values.get(REFRESH_TOKEN_KEY)).toBe('refresh-1')
  })

  it('shows field errors', async () => {
    const { calls } = withFetch(() => jsonResponse(500, {}))
    const { store } = createMemoryStore()
    await renderAuthApp(store, '/register')

    await fillAndSubmit('  ', 'not-an-email', '')

    expect(await screen.findByText('Informe seu nome.')).toBeOnTheScreen()
    expect(screen.getByText('Informe um e-mail válido.')).toBeOnTheScreen()
    expect(screen.getByText('Informe a senha.')).toBeOnTheScreen()
    expect(calls).toHaveLength(0)
  })

  it('requires the same minimum password length as the web', async () => {
    const { calls } = withFetch(() => jsonResponse(500, {}))
    const { store } = createMemoryStore()
    await renderAuthApp(store, '/register')

    await fillAndSubmit('João', 'joao@example.com', '1234567')

    expect(
      await screen.findByText('A senha deve ter no mínimo 8 caracteres'),
    ).toBeOnTheScreen()
    expect(calls).toHaveLength(0)
  })

  it('shows the API message when the email is taken', async () => {
    withFetch(() =>
      jsonResponse(409, { message: 'Já existe uma conta com este e-mail.' }),
    )
    const { store } = createMemoryStore()
    const app = await renderAuthApp(store, '/register')

    await fillAndSubmit('João', 'joao@example.com', 'secret123')

    expect(
      await screen.findByText('Já existe uma conta com este e-mail.'),
    ).toBeOnTheScreen()
    expect(app.getPathname()).toBe('/register')
  })
})
