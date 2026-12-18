import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'

import { router } from 'expo-router'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { AdvisorScreen } from './advisor-screen'

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const advisor = {
  summary: null,
  questionsAvailable: true,
  messages: [] as unknown[],
  goals: [],
  profile: {
    household: 'PARTNER_SHARED_BILLS',
    dependentsCount: 1,
    adviceStyle: 'DIRECT',
  },
}

function simulation(extra: Record<string, unknown> = {}) {
  return {
    id: 's1',
    description: 'TV',
    totalCents: 320_000,
    installments: 10,
    paymentMethod: 'CARD',
    firstDueDate: null,
    decision: 'PENDING',
    alertActive: false,
    alertedAt: null,
    recurrenceId: null,
    comment: null,
    createdAt: '2026-12-10T12:00:00.000Z',
    result: {
      installmentCents: 32_000,
      spendable: {
        beforeCents: 50_000,
        afterCents: 18_000,
        untilDate: '2026-12-15',
        noIncomeConfigured: false,
      },
      typicalSurplus: { beforeCents: 100_000, afterCents: 68_000 },
      wait: { months: 4, month: '2027-04' },
    },
    ...extra,
  }
}

type Routes = Record<string, () => Response | Promise<Response>>

function stub(
  routes: Routes = {},
  simulations: unknown[] = [],
  data = advisor,
) {
  return withFetch((path, _search, method) => {
    const route = routes[`${method} ${path}`]
    if (route) return route()
    if (path === '/advisor') return jsonResponse(200, data)
    if (path === '/advisor/simulations' && method === 'GET')
      return jsonResponse(200, { simulations })
    if (path === '/advisor/suggestions') {
      return jsonResponse(200, {
        suggestions: ['Como está minha saúde financeira?'],
      })
    }
    if (path === '/accounts') {
      return jsonResponse(200, {
        accounts: [
          { id: 'a1', name: 'Caixa', type: 'BANK' },
          { id: 'c1', name: 'Nubank', type: 'CREDIT' },
        ],
      })
    }
    return jsonResponse(404, { message: 'not stubbed' })
  })
}

const sent = (stubbed: ReturnType<typeof stub>, path: string) =>
  stubbed.calls.filter((call) => call.path === path)

async function openSimulator() {
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Posso comprar…?' }),
  )
}

describe('AdvisorScreen: simulação', () => {
  it('shows field errors and does not submit', async () => {
    const stubbed = stub()
    await renderWithApi(<AdvisorScreen />)
    await openSimulator()

    await fireEvent.press(screen.getByRole('button', { name: 'Simular' }))

    expect(
      await screen.findByText('Informe o que vai comprar.'),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Informe um valor maior que zero.'),
    ).toBeOnTheScreen()
    expect(
      sent(stubbed, '/advisor/simulations').filter((call) => call.body),
    ).toEqual([])
  })

  it('submits and shows both scenarios', async () => {
    const stubbed = stub({
      'POST /advisor/simulations': () =>
        jsonResponse(201, { simulation: simulation() }),
    })
    await renderWithApi(<AdvisorScreen />)
    await openSimulator()

    await fireEvent.changeText(screen.getByLabelText('O que vai comprar'), 'TV')
    await fireEvent.changeText(screen.getByLabelText('Valor total'), '3.200,00')
    await fireEvent.press(screen.getByRole('radio', { name: 'Cartão' }))
    await fireEvent.changeText(screen.getByLabelText('Parcelas'), '10')
    await fireEvent.press(screen.getByRole('button', { name: 'Simular' }))

    expect(
      await screen.findByText(
        'Juntando a sobra típica, dá em 4 meses (abril de 2027).',
      ),
    ).toBeOnTheScreen()
    expect(screen.getByText(/R\$\s500,00 → R\$\s180,00/)).toBeOnTheScreen()
    expect(screen.getByText(/R\$\s1\.000,00 → R\$\s680,00/)).toBeOnTheScreen()
    expect(screen.getByText(/10x de R\$\s320,00/)).toBeOnTheScreen()
    expect(
      sent(stubbed, '/advisor/simulations').find((call) => call.body)?.body,
    ).toEqual({
      description: 'TV',
      totalCents: 320_000,
      installments: 10,
      paymentMethod: 'CARD',
    })
  })

  it('shows the no-history text when typical surplus is null', async () => {
    stub({}, [
      simulation({
        result: { ...simulation().result, typicalSurplus: null, wait: null },
      }),
    ])
    await renderWithApi(<AdvisorScreen />)
    expect(
      await screen.findByText('Sem meses suficientes para a sobra típica.'),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Com a sobra atual não dá para juntar.'),
    ).toBeOnTheScreen()
  })

  it('waiting turns on the alert', async () => {
    const stubbed = stub(
      {
        'PATCH /advisor/simulations/s1/decision': () =>
          jsonResponse(200, {
            simulation: simulation({ decision: 'WAITING', alertActive: true }),
          }),
      },
      [simulation()],
    )
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Vou esperar' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Desligar alerta' }),
    ).toBeOnTheScreen()
    expect(sent(stubbed, '/advisor/simulations/s1/decision')[0]?.body).toEqual({
      decision: 'WAITING',
    })
  })

  it('a booklet bought asks before creating the recurrence', async () => {
    const booklet = simulation({
      paymentMethod: 'BOOKLET',
      installments: 12,
      firstDueDate: '2027-01-07',
      totalCents: 300_000,
      result: { ...simulation().result, installmentCents: 25_000 },
    })
    const stubbed = stub(
      {
        'PATCH /advisor/simulations/s1/decision': () =>
          jsonResponse(200, {
            simulation: { ...booklet, decision: 'BOUGHT', recurrenceId: 'r1' },
          }),
      },
      [booklet],
    )
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Comprei' }),
    )
    expect(
      screen.getByText(/Criar o recorrente de 12 parcelas de R\$\s250,00\?/),
    ).toBeOnTheScreen()
    expect(sent(stubbed, '/advisor/simulations/s1/decision')).toEqual([])
    await fireEvent.press(await screen.findByRole('radio', { name: 'Caixa' }))
    expect(screen.queryByRole('radio', { name: 'Nubank' })).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Criar e registrar' }),
    )

    expect(
      await screen.findByText(
        'Compra registrada. Recorrente de 12 parcelas criado.',
      ),
    ).toBeOnTheScreen()
    expect(sent(stubbed, '/advisor/simulations/s1/decision')[0]?.body).toEqual({
      decision: 'BOUGHT',
      accountId: 'a1',
    })
  })

  it('shows the API conflict message', async () => {
    stub(
      {
        'PATCH /advisor/simulations/s1/decision': () =>
          jsonResponse(409, { message: 'A compra já foi registrada.' }),
      },
      [simulation()],
    )
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Comprei' }),
    )

    expect(
      await screen.findByText('A compra já foi registrada.'),
    ).toBeOnTheScreen()
  })

  it('the comment button shows the comment', async () => {
    stub(
      {
        'POST /advisor/simulations/s1/comment': () =>
          jsonResponse(200, { comment: 'Cabe, mas aperta.' }),
      },
      [simulation()],
    )
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Comentário do consultor' }),
    )

    expect(await screen.findByText('Cabe, mas aperta.')).toBeOnTheScreen()
  })

  it('shows unavailable when the comment is null', async () => {
    stub(
      {
        'POST /advisor/simulations/s1/comment': () =>
          jsonResponse(200, { comment: null }),
      },
      [simulation()],
    )
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Comentário do consultor' }),
    )

    expect(
      await screen.findByText('Comentário indisponível no momento.'),
    ).toBeOnTheScreen()
  })
})

describe('AdvisorScreen: estilo de conselho', () => {
  it('shows the saved advice style checked', async () => {
    stub()
    await renderWithApi(<AdvisorScreen />)
    expect(
      await screen.findByText('Como prefere os conselhos?'),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: 'Direto e estratégico' }),
    ).toBeChecked()
    expect(
      screen.getByRole('radio', { name: 'Educativo e cauteloso' }),
    ).not.toBeChecked()
  })

  it('saves the other style and confirms it', async () => {
    let current = advisor
    const stubbed = stub({
      'GET /advisor': () => jsonResponse(200, current),
      'PATCH /profile/answers': () => {
        current = {
          ...advisor,
          profile: { ...advisor.profile, adviceStyle: 'EDUCATIONAL' },
        }
        return jsonResponse(200, {})
      },
    })
    await renderWithApi(<AdvisorScreen />)
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Educativo e cauteloso' }),
    )
    expect(
      await screen.findByText('Estilo de conselho salvo.'),
    ).toBeOnTheScreen()
    expect(sent(stubbed, '/profile/answers').map((c) => c.body)).toEqual([
      { adviceStyle: 'EDUCATIONAL' },
    ])
    expect(
      screen.getByRole('radio', { name: 'Educativo e cauteloso' }),
    ).toBeChecked()
  })

  it('restores the previous style when saving fails', async () => {
    stub({ 'PATCH /profile/answers': () => jsonResponse(500, {}) })
    await renderWithApi(<AdvisorScreen />)
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Educativo e cauteloso' }),
    )
    expect(
      await screen.findByText(
        'Não foi possível salvar o estilo. Tente novamente.',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: 'Direto e estratégico' }),
    ).toBeChecked()
  })

  it('disables the choice while saving', async () => {
    stub({ 'PATCH /profile/answers': () => new Promise<Response>(() => {}) })
    await renderWithApi(<AdvisorScreen />)
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Educativo e cauteloso' }),
    )
    await waitFor(() =>
      expect(
        screen.getByRole('radio', { name: 'Direto e estratégico' }),
      ).toBeDisabled(),
    )
  })
})

describe('AdvisorScreen: perfil, sugestões e chat', () => {
  it('shows the family and the advice style from the onboarding', async () => {
    stub({})
    await renderWithApi(<AdvisorScreen />)

    expect(await screen.findByText('Casado(a), 1 dependente')).toBeOnTheScreen()
    expect(screen.getByText('Estilo: direto')).toBeOnTheScreen()
  })

  it('adjusting the profile opens the family step of the onboarding', async () => {
    stub({})
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Ajustar' }),
    )
    expect(router.push).toHaveBeenCalledWith('/onboarding?step=3')
  })

  it('a suggestion sends the question to the chat', async () => {
    const stubbed = stub({
      'POST /advisor/questions': () =>
        jsonResponse(200, { answer: 'Boa.', proposals: [] }),
    })
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Como está minha saúde financeira?',
      }),
    )

    expect(await screen.findByText('Boa.')).toBeOnTheScreen()
    expect(sent(stubbed, '/advisor/questions')[0]?.body).toEqual({
      question: 'Como está minha saúde financeira?',
    })
  })

  it('asks and shows the answer in the chat', async () => {
    stub({
      'POST /advisor/questions': () =>
        jsonResponse(200, { answer: 'Corte R$ 200.', proposals: [] }),
    })
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.changeText(
      await screen.findByLabelText('Pergunte ao consultor'),
      'e o que corto?',
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Corte R$ 200.')).toBeOnTheScreen()
    expect(screen.getByText('e o que corto?')).toBeOnTheScreen()
  })

  it('accepts a proposed goal', async () => {
    const withProposal = {
      ...advisor,
      messages: [
        {
          role: 'ASSISTANT',
          text: 'Corte o Delivery.',
          proposals: [
            { kind: 'CATEGORY', category: 'Delivery', targetCents: 30_000 },
          ],
        },
      ],
    }
    const stubbed = stub(
      { 'POST /advisor/goals': () => jsonResponse(201, { id: 'g1' }) },
      [],
      withProposal,
    )
    await renderWithApi(<AdvisorScreen />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: /^Aceitar meta: Delivery até R\$\s300,00 por mês$/,
      }),
    )

    await waitFor(() =>
      expect(sent(stubbed, '/advisor/goals')[0]?.body).toEqual({
        kind: 'CATEGORY',
        category: 'Delivery',
        targetCents: 30_000,
      }),
    )
  })

  it('pull to refresh refetches the advisor and the simulations', async () => {
    const stubbed = stub()
    await renderWithApi(<AdvisorScreen />)
    await screen.findByText('Casado(a), 1 dependente')
    const before = stubbed.calls.length

    const scroll = screen.getByTestId('advisor-scroll')
    await act(async () => scroll.props.refreshControl.props.onRefresh())

    const paths = stubbed.calls.slice(before).map((call) => call.path)
    expect(paths).toEqual(
      expect.arrayContaining([
        '/advisor',
        '/advisor/simulations',
        '/advisor/suggestions',
      ]),
    )
    expect(
      within(scroll).getByText('Casado(a), 1 dependente'),
    ).toBeOnTheScreen()
  })
})
