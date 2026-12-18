import { fireEvent, screen } from 'expo-router/testing-library'

import {
  createMemoryStore,
  jsonResponse,
  renderAuthApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'

afterEach(restoreFetch)

async function openWelcome() {
  withFetch(() => jsonResponse(500, {}))
  const { store } = createMemoryStore()
  return renderAuthApp(store, '/welcome')
}

describe('WelcomeScreen', () => {
  it('shows the FINORA welcome copy and Fino', async () => {
    await openWelcome()
    expect(await screen.findByText('FINORA')).toBeOnTheScreen()
    expect(screen.getByText('Consultor IA')).toBeOnTheScreen()
    expect(
      screen.getByText(
        'Oi! Eu sou o Fino. Em 4 perguntas rápidas vou conhecer sua realidade e montar seu plano!',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('header', {
        name: 'Sua vida financeira no piloto automático',
      }),
    ).toBeOnTheScreen()
    expect(
      screen.getByText(
        'Orientação personalizada para sua renda, sua família e seus objetivos.',
      ),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText('Fino, mascote do FINORA')).toBeOnTheScreen()
  })

  it('"Começar agora" opens the sign up', async () => {
    const app = await openWelcome()
    await fireEvent.press(await screen.findByText('Começar agora'))
    expect(app.getPathname()).toBe('/register')
  })

  it('"Já tenho uma conta" opens the login', async () => {
    const app = await openWelcome()
    await fireEvent.press(await screen.findByText('Já tenho uma conta'))
    expect(app.getPathname()).toBe('/login')
  })
})
