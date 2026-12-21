import { EMPTY_ONBOARDING_ANSWERS } from '@myfinances/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, fireEvent, waitFor, within } from '@testing-library/react-native'
import { screen } from 'expo-router/testing-library'
import { REFRESH_TOKEN_KEY } from '@/auth/session'
import { HIDE_VALUES_STORAGE_KEY } from '@/components/hide-values'
import {
  createMemoryStore,
  jsonResponse,
  renderTabsApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'
import { goalFixture } from '@/test-utils/goal-api'

beforeEach(async () => {
  await AsyncStorage.clear()
})
afterEach(restoreFetch)

const dashboard = {
  today: '2026-10-22',
  balanceCents: 250000,
  netWorthCents: 250000,
  nextIncome: {
    recurrenceId: 'r1',
    description: 'Salário',
    date: '2026-11-05',
    amountCents: 500000,
  },
  windowEnd: '2026-11-05',
  days: 15,
  noIncomeConfigured: false,
  payables: [
    {
      kind: 'BILL',
      refId: 'k1:2026-10-10',
      description: 'Fatura Caixa',
      dueDate: '2026-10-10',
      amountCents: 31833,
    },
    {
      kind: 'RECURRENCE',
      refId: 'r9',
      description: 'Aluguel',
      dueDate: '2026-10-25',
      amountCents: 150000,
    },
  ],
  payableTotalCents: 181833,
  availableCents: 70000,
  perDayCents: 4666,
  cardsMissingCycle: [],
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
      {
        key: 'wallet',
        kind: 'WALLET',
        name: 'Carteira',
        logoUrl: null,
        balanceCents: -1000,
        accounts: [
          { id: 'w', name: 'Carteira', number: null, balanceCents: -1000 },
        ],
      },
    ],
  },
  cards: {
    totalCents: 488539,
    limitCents: 584707,
    limitUsedCents: 488539,
    items: [
      {
        id: 'k1',
        name: 'CAIXA ELO MAIS INTERNACIONAL',
        number: '0187',
        balanceCents: 423373,
        creditLimitCents: 500000,
      },
      {
        id: 'k2',
        name: 'gold',
        number: '9832',
        balanceCents: 0,
        creditLimitCents: 4707,
      },
    ],
  },
  flow: [
    ...[
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
    ].map((month) => ({ month, creditCents: 0, debitCents: 0, cardCents: 0 })),
    {
      month: '2026-09',
      creditCents: 400000,
      debitCents: 90000,
      cardCents: 30000,
    },
    {
      month: '2026-10',
      creditCents: 500000,
      debitCents: 120000,
      cardCents: 45000,
    },
  ],
}

const emptyDashboard = {
  ...dashboard,
  banks: { totalCents: 0, groups: [] },
  cards: { totalCents: 0, limitCents: null, limitUsedCents: 0, items: [] },
}

const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString()

function connection(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    connectorName: 'Bradesco',
    status: 'UPDATED',
    consentExpiresAt: null,
    lastSyncedAt: hoursAgo(3),
    lastError: null,
    accounts: [],
    ...overrides,
  }
}

const advisor = {
  summary: { day: '2026-10-22', points: ['Você gastou menos com mercado.'] },
  questionsAvailable: true,
  messages: [],
  goals: [],
  profile: { household: null, dependentsCount: null, adviceStyle: null },
}

interface Answers {
  dashboard?: () => Response
  connections?: unknown[]
  profile?: () => Response
  advisor?: () => Response
  goals?: unknown[]
  notifications?: () => Response
  profileAnswers?: () => Response
}

function profileAnswers(over: Record<string, unknown> = {}) {
  return {
    answers: EMPTY_ONBOARDING_ANSWERS,
    completedAt: null,
    dismissedAt: null,
    reserve: {
      targetMonths: 6,
      reasons: ['DEFAULT'],
      savedCents: 0,
      essentialMedianCents: 0,
      targetCents: null,
      estimated: false,
    },
    ...over,
  }
}

function handle(answers: Answers = {}) {
  return (path: string) => {
    if (path.endsWith('/mobile/sessions/refresh')) {
      return jsonResponse(201, { token: 'access', refreshToken: 'refresh-2' })
    }
    if (path.endsWith('/dashboard')) {
      return answers.dashboard?.() ?? jsonResponse(200, dashboard)
    }
    if (path.endsWith('/connections')) {
      return jsonResponse(200, {
        connections: answers.connections ?? [connection()],
      })
    }
    if (path.endsWith('/profile/answers')) {
      return (
        answers.profileAnswers?.() ??
        jsonResponse(404, { message: 'not found' })
      )
    }
    if (path.endsWith('/profile')) {
      return (
        answers.profile?.() ??
        jsonResponse(200, {
          user: { id: 'u', name: 'João Dias', email: 'j@x' },
        })
      )
    }
    if (path.endsWith('/advisor')) {
      return answers.advisor?.() ?? jsonResponse(200, advisor)
    }
    if (path.endsWith('/goals')) {
      return jsonResponse(200, {
        goals: answers.goals ?? [],
        freeSurplusCents: null,
      })
    }
    if (path.endsWith('/notifications')) {
      return (
        answers.notifications?.() ??
        jsonResponse(200, { notifications: [], unreadCount: 0 })
      )
    }
    if (path.endsWith('/sync')) return jsonResponse(200, { synced: 0 })
    return jsonResponse(404, { message: 'not found' })
  }
}

function signedInStore() {
  return createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' }).store
}

async function renderHome(answers: Answers = {}) {
  const stub = withFetch(handle(answers))
  const app = await renderTabsApp(signedInStore())
  return { stub, app }
}

function section(testID: string) {
  return within(screen.getByTestId(testID))
}

describe('Home tab', () => {
  it('invites to the onboarding until it is answered', async () => {
    const { app } = await renderHome({
      profileAnswers: () => jsonResponse(200, profileAnswers()),
    })

    const card = await screen.findByLabelText('Conte sobre você (2 min)')
    expect(
      within(card).getByText(
        '4 perguntas rápidas sobre renda, família e prioridade ajustam sua reserva de emergência e as dicas do consultor.',
      ),
    ).toBeTruthy()
    await fireEvent.press(within(card).getByRole('button', { name: 'Começar' }))

    expect(app.getPathname()).toBe('/onboarding')
  })

  it('dismisses the onboarding invite with "Agora não"', async () => {
    let dismissed = false
    const { stub } = await renderHome({
      profileAnswers: () =>
        jsonResponse(
          200,
          profileAnswers(
            dismissed ? { dismissedAt: '2026-10-05T12:00:00.000Z' } : {},
          ),
        ),
    })

    const card = await screen.findByLabelText('Conte sobre você (2 min)')
    dismissed = true
    await fireEvent.press(
      within(card).getByRole('button', { name: 'Agora não' }),
    )

    await waitFor(() =>
      expect(screen.queryByLabelText('Conte sobre você (2 min)')).toBeNull(),
    )
    expect(
      stub.calls.filter((c) => c.path.endsWith('/profile/answers') && c.body),
    ).toEqual([{ path: '/profile/answers', body: { dismiss: true } }])
  })

  it('does not invite once the onboarding is completed', async () => {
    const { stub } = await renderHome({
      profileAnswers: () =>
        jsonResponse(
          200,
          profileAnswers({ completedAt: '2026-10-01T12:00:00.000Z' }),
        ),
    })

    expect(await screen.findByText('Nubank')).toBeOnTheScreen()
    await waitFor(() =>
      expect(stub.calls.some((c) => c.path.endsWith('/profile/answers'))).toBe(
        true,
      ),
    )
    expect(screen.queryByLabelText('Conte sobre você (2 min)')).toBeNull()
  })

  it('shows each account balance from the dashboard', async () => {
    await renderHome()

    expect(await screen.findByText('Nubank')).toBeOnTheScreen()
    expect(screen.getByText('Conta corrente')).toBeOnTheScreen()
    expect(screen.getByText('Caixinha')).toBeOnTheScreen()
    expect(screen.getAllByText(/1\.000,00/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/500,50/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/1\.500,50/).length).toBeGreaterThan(0)
  })

  it('shows the loading state first', async () => {
    await renderHome()

    expect(await screen.findByText('Carregando suas contas…')).toBeOnTheScreen()
    expect(await screen.findByText('Nubank')).toBeOnTheScreen()
  })

  it('shows the error state and retries', async () => {
    const { stub } = await renderHome({
      dashboard: () => jsonResponse(500, { message: 'boom' }),
    })

    expect(
      await screen.findByText('Não foi possível carregar suas contas.'),
    ).toBeOnTheScreen()

    stub.setHandler(handle())
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar de novo' }),
    )

    expect(await screen.findByText('Nubank')).toBeOnTheScreen()
  })

  it('shows the empty state without accounts', async () => {
    await renderHome({ dashboard: () => jsonResponse(200, emptyDashboard) })

    expect(
      await screen.findByText('Nenhuma conta conectada ainda.'),
    ).toBeOnTheScreen()
  })

  it('forgets the cached data when the API ends the session', async () => {
    const { stub, app } = await renderHome()
    expect(await screen.findByText('Nubank')).toBeOnTheScreen()

    stub.setHandler(() => jsonResponse(401, { message: 'Sessão expirada.' }))
    await act(() => app.queryClient.refetchQueries({ queryKey: ['dashboard'] }))

    expect(await screen.findByText('Começar agora')).toBeOnTheScreen()
    expect(app.queryClient.getQueryCache().getAll()).toEqual([])
  })

  it('greets with the first name', async () => {
    await renderHome()

    expect(
      await screen.findByRole('header', {
        name: /^(Bom dia|Boa tarde|Boa noite), João$/,
      }),
    ).toBeOnTheScreen()
  })

  it('shows only the greeting while the profile is not loaded', async () => {
    await renderHome({ profile: () => jsonResponse(500, { message: 'boom' }) })

    expect(
      await screen.findByRole('header', {
        name: /^(Bom dia|Boa tarde|Boa noite)$/,
      }),
    ).toBeOnTheScreen()
  })

  it('shows the connection status with the last sync', async () => {
    await renderHome({
      connections: [
        connection({ id: 'c1', lastSyncedAt: hoursAgo(5) }),
        connection({ id: 'c2', lastSyncedAt: hoursAgo(2) }),
      ],
    })

    expect(
      await screen.findByText(
        '2 contas conectadas via Pluggy · sincronizado há 2 h',
      ),
    ).toBeOnTheScreen()
  })

  it('says no account is connected when there are no connections', async () => {
    await renderHome({ connections: [] })

    expect(await screen.findByText('Nenhuma conta conectada')).toBeOnTheScreen()
  })

  it('shows the attention notice when a connection has an error', async () => {
    await renderHome({ connections: [connection({ lastError: 'boom' })] })

    expect(
      await screen.findByText('Uma conexão precisa de atenção'),
    ).toBeOnTheScreen()
    expect(screen.queryByText(/via Pluggy/)).not.toBeOnTheScreen()
  })

  it('the attention notice opens the connections screen', async () => {
    await renderHome({ connections: [connection({ lastError: 'boom' })] })

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Uma conexão precisa de atenção',
      }),
    )

    expect(screen).toHavePathname('/connections')
  })

  it('shows the notices for missing salary and card cycle', async () => {
    await renderHome({
      dashboard: () =>
        jsonResponse(200, {
          ...dashboard,
          noIncomeConfigured: true,
          cardsMissingCycle: [{ id: 'k2', name: 'gold' }],
        }),
    })

    expect(
      await screen.findByText(
        'Confirme seu salário em Recorrentes para a projeção ir até o próximo recebimento.',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Configure o ciclo de fatura em Cartões: gold.'),
    ).toBeOnTheScreen()
  })

  it('shows the net worth and the month result', async () => {
    await renderHome()

    await screen.findByTestId('net-worth-card')
    const worth = section('net-worth-card')
    expect(worth.getByText('R$ 2.500,00')).toBeOnTheScreen()
    expect(worth.getByText('+R$ 3.350,00 este mês')).toBeOnTheScreen()
    expect(worth.getByText('Saldo em contas')).toBeOnTheScreen()
    expect(worth.getByText('R$ 1.500,50')).toBeOnTheScreen()
    expect(worth.getByText('Cartões')).toBeOnTheScreen()
    expect(worth.getByText('R$ 4.885,39')).toBeOnTheScreen()
    expect(worth.getByText('84% do limite usado')).toBeOnTheScreen()
  })

  it('signs a negative month result with a minus', async () => {
    await renderHome({
      dashboard: () =>
        jsonResponse(200, {
          ...dashboard,
          flow: [
            ...dashboard.flow.slice(0, -1),
            {
              month: '2026-10',
              creditCents: 0,
              debitCents: 20000,
              cardCents: 0,
            },
          ],
        }),
    })

    await screen.findByTestId('net-worth-card')
    expect(
      section('net-worth-card').getByText('-R$ 200,00 este mês'),
    ).toBeOnTheScreen()
  })

  it('hides the limit lines when no card has a limit', async () => {
    await renderHome({
      dashboard: () =>
        jsonResponse(200, {
          ...dashboard,
          cards: {
            ...dashboard.cards,
            limitCents: null,
            limitUsedCents: 0,
            items: dashboard.cards.items.map((item) => ({
              ...item,
              creditLimitCents: null,
            })),
          },
        }),
    })

    await screen.findByTestId('net-worth-card')
    expect(screen.queryByText(/do limite usado/)).not.toBeOnTheScreen()
    expect(screen.queryByText(/^Limite /)).not.toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /gold/ })).toBeOnTheScreen()
  })

  it('bank card opens the statement filtered by its accounts', async () => {
    const { app } = await renderHome()
    await screen.findByTestId('accounts-carousel')

    await fireEvent.press(
      section('accounts-carousel').getByRole('button', { name: /Nubank/ }),
    )

    expect(app.getPathname()).toBe('/statement')
    expect(app.getSearchParams()).toMatchObject({
      accountId: 'a1,a2',
      at: expect.any(String),
    })
  })

  it('card opens the statement filtered by the card', async () => {
    const { app } = await renderHome()
    await screen.findByTestId('accounts-carousel')
    const caixa = section('accounts-carousel').getByRole('button', {
      name: /CAIXA ELO/,
    })
    const content = within(caixa)
    expect(content.getByText('R$ 4.233,73')).toBeOnTheScreen()
    expect(content.getByText('xxxx 0187')).toBeOnTheScreen()
    expect(content.getByText('Limite R$ 5.000,00')).toBeOnTheScreen()

    await fireEvent.press(caixa)

    expect(app.getPathname()).toBe('/statement')
    expect(app.getSearchParams()).toMatchObject({
      accountId: 'k1',
      at: expect.any(String),
    })
  })

  it('shows elapsed days and how much can be spent per day', async () => {
    await renderHome()

    await screen.findByTestId('spend-card')
    const spend = section('spend-card')
    expect(spend.getByText('R$ 700,00')).toBeOnTheScreen()
    expect(spend.getByText('Dias decorridos: 22/31')).toBeOnTheScreen()
    expect(spend.getByRole('progressbar')).toHaveProp('accessibilityValue', {
      min: 0,
      max: 31,
      now: 22,
    })
    expect(
      spend.getByText('R$ 46,66/dia até Salário (05/11/2026)'),
    ).toBeOnTheScreen()
  })

  it('shows the month credits, debits and card purchases against the previous month', async () => {
    await renderHome()

    await screen.findByTestId('flow-summary')
    const month = section('flow-summary')
    expect(month.getByText('R$ 5.000,00')).toBeOnTheScreen()
    expect(month.getByText('R$ 1.200,00')).toBeOnTheScreen()
    expect(month.getByText('R$ 450,00')).toBeOnTheScreen()
    expect(month.getByText('R$ 3.350,00')).toBeOnTheScreen()
    expect(month.getByText('+25%')).toBeOnTheScreen()
    expect(month.getByText('+33%')).toBeOnTheScreen()
    expect(month.getByText('vs mês anterior (R$ 4.000,00)')).toBeOnTheScreen()
    expect(
      screen.getByLabelText(/10\/2026 créditos R\$ 5\.000,00/),
    ).toBeOnTheScreen()
  })

  it('lists payables with due label and type', async () => {
    await renderHome()

    await screen.findByTestId('payables-card')
    const payables = section('payables-card')
    expect(payables.getByText('R$ 1.818,33')).toBeOnTheScreen()
    const overdue = within(payables.getByLabelText('Vencidas'))
    expect(overdue.getByText('Fatura Caixa')).toBeOnTheScreen()
    expect(overdue.getByText('vencida há 12 dias')).toBeOnTheScreen()
    expect(overdue.getByText('10/10')).toBeOnTheScreen()
    expect(overdue.getByText('Fatura')).toBeOnTheScreen()
    const upcoming = within(payables.getByLabelText('A vencer'))
    expect(upcoming.getByText('Aluguel')).toBeOnTheScreen()
    expect(upcoming.getByText('em 3 dias')).toBeOnTheScreen()
    expect(upcoming.getByText('Recorrente')).toBeOnTheScreen()
  })

  it('says there is nothing to pay until the window end', async () => {
    await renderHome({
      dashboard: () =>
        jsonResponse(200, { ...dashboard, payables: [], payableTotalCents: 0 }),
    })

    expect(
      await screen.findByText('Nada a pagar até 05/11/2026.'),
    ).toBeOnTheScreen()
  })

  it('eye hides every money value on the page', async () => {
    await AsyncStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    await renderHome({
      advisor: () =>
        jsonResponse(200, {
          ...advisor,
          summary: {
            day: '2026-10-22',
            points: ['Sobra R$ 1.234,56 este mês'],
          },
        }),
    })

    await screen.findByText('Dias decorridos: 22/31')
    await screen.findByRole('button', { name: 'Mostrar valores' })
    await screen.findByText('Sobra R$ ••••• este mês')

    expect(screen.queryAllByText(/R\$\s?\d/)).toHaveLength(0)
    const chart = screen.getByLabelText(/Gráfico da evolução mensal/)
    expect(chart.props.accessibilityLabel).not.toMatch(/R\$\s?\d/)
  })

  it('eye button hides the values on press', async () => {
    await renderHome()
    await screen.findByText('Dias decorridos: 22/31')
    expect(screen.queryAllByText(/R\$\s?\d/).length).toBeGreaterThan(0)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )

    expect(screen.queryAllByText(/R\$\s?\d/)).toHaveLength(0)
  })

  it('syncs once on open and forces it with the button', async () => {
    const { stub } = await renderHome()
    await screen.findByText('Nubank')
    const syncs = () => stub.calls.filter((call) => call.path.endsWith('/sync'))
    expect(syncs()).toHaveLength(1)

    await fireEvent.press(screen.getByRole('button', { name: 'Sincronizar' }))

    expect(syncs()).toHaveLength(2)
  })

  it('marks transactions, connections and the review stale when the sync ends', async () => {
    const { app } = await renderHome()
    await screen.findByText('Nubank')
    for (const key of ['transactions', 'transaction-review']) {
      app.queryClient.setQueryData([key, 'seed'], {})
    }

    await fireEvent.press(screen.getByRole('button', { name: 'Sincronizar' }))

    await waitFor(() => {
      for (const key of ['transactions', 'transaction-review']) {
        expect(
          app.queryClient.getQueryState([key, 'seed'])?.isInvalidated,
        ).toBe(true)
      }
    })
  })

  it('pull to refresh refetches the dashboard and the connections', async () => {
    const { stub } = await renderHome()
    await screen.findByText('Nubank')
    const count = (suffix: string) =>
      stub.calls.filter((call) => call.path.endsWith(suffix)).length
    const before = {
      dashboard: count('/dashboard'),
      connections: count('/connections'),
    }

    const scroll = screen.getByTestId('home-scroll')
    await act(async () => scroll.props.refreshControl.props.onRefresh())

    await screen.findByText('Nubank')
    expect(count('/dashboard')).toBe(before.dashboard + 1)
    expect(count('/connections')).toBe(before.connections + 1)
  })

  it('shows the advisor summary', async () => {
    await renderHome()

    expect(
      await screen.findByText('Você gastou menos com mercado.'),
    ).toBeOnTheScreen()
  })

  it('advisor card opens the advisor tab', async () => {
    const { app } = await renderHome()
    await screen.findByText('Você gastou menos com mercado.')

    await fireEvent.press(
      screen.getByRole('button', { name: 'Conversar com o consultor' }),
    )

    expect(app.getPathname()).toBe('/advisor')
  })

  it('hides the advisor card when the advisor fails to load', async () => {
    await renderHome({ advisor: () => jsonResponse(500, { message: 'boom' }) })
    await screen.findByText('Nubank')

    expect(
      screen.queryByText('Conversar com o consultor'),
    ).not.toBeOnTheScreen()
  })

  it('shows the three active goals with the nearest deadline and opens Metas', async () => {
    const { app } = await renderHome({
      goals: [
        goalFixture({ id: 'a', name: 'Sem prazo', deadlineMonth: null }),
        goalFixture({ id: 'b', name: 'Carro', deadlineMonth: '2029-01' }),
        goalFixture({
          id: 'c',
          name: 'Viagem',
          deadlineMonth: '2027-06',
          savedCents: 60_000,
          targetCents: 120_000,
        }),
        goalFixture({ id: 'd', name: 'Reserva', deadlineMonth: '2028-01' }),
        goalFixture({
          id: 'e',
          name: 'Pausada',
          deadlineMonth: '2027-01',
          status: 'PAUSED',
        }),
      ],
    })

    const card = within(await screen.findByTestId('goals-card'))
    expect(
      card.getAllByTestId('home-goal').map((g) => g.props.accessibilityLabel),
    ).toEqual(['Viagem', 'Reserva', 'Carro'])
    expect(card.getByText('50%')).toBeOnTheScreen()
    expect(card.getByText('R$ 600,00 de R$ 1.200,00')).toBeOnTheScreen()
    await fireEvent.press(card.getByRole('button', { name: 'Ver metas' }))
    expect(app.getPathname()).toBe('/goals')
  })

  it('hides the goals card without active goals', async () => {
    await renderHome({ goals: [goalFixture({ status: 'COMPLETED' })] })
    await screen.findByText('Nubank')

    expect(screen.queryByTestId('goals-card')).not.toBeOnTheScreen()
  })

  it('eye hides the goal values', async () => {
    await AsyncStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    await renderHome({ goals: [goalFixture()] })

    const card = within(await screen.findByTestId('goals-card'))
    await screen.findByRole('button', { name: 'Mostrar valores' })
    expect(card.queryAllByText(/R\$\s?\d/)).toHaveLength(0)
    expect(card.getByText('40,5%')).toBeOnTheScreen()
  })

  describe('notifications bell', () => {
    const unread = (unreadCount: number) => () =>
      jsonResponse(200, { notifications: [], unreadCount })

    it('shows the unread count on the badge', async () => {
      await renderHome({ notifications: unread(3) })

      const bell = await screen.findByLabelText('Avisos (3 não lidos)')
      expect(within(bell).getByText('3')).toBeOnTheScreen()
    })

    it('caps the badge at 9+', async () => {
      await renderHome({ notifications: unread(12) })

      const bell = await screen.findByLabelText('Avisos (12 não lidos)')
      expect(within(bell).getByText('9+')).toBeOnTheScreen()
    })

    it('shows no badge without unread notifications', async () => {
      const { stub } = await renderHome({ notifications: unread(0) })

      const bell = await screen.findByLabelText('Avisos')
      await waitFor(() =>
        expect(stub.calls.some((c) => c.path.endsWith('/notifications'))).toBe(
          true,
        ),
      )
      expect(within(bell).queryByText('0')).toBeNull()
      expect(screen.queryByLabelText(/não lidos/)).toBeNull()
    })

    it('opens the notifications center when pressed', async () => {
      const { app } = await renderHome({ notifications: unread(1) })

      await fireEvent.press(
        await screen.findByLabelText('Avisos (1 não lidos)'),
      )

      expect(app.getPathname()).toBe('/notifications')
    })

    it('keeps the greeting and a badge-less bell when the request fails', async () => {
      const { stub } = await renderHome({
        notifications: () => jsonResponse(500, { message: 'boom' }),
      })

      expect(
        await screen.findByRole('header', {
          name: /^(Bom dia|Boa tarde|Boa noite), João$/,
        }),
      ).toBeOnTheScreen()
      await waitFor(() =>
        expect(stub.calls.some((c) => c.path.endsWith('/notifications'))).toBe(
          true,
        ),
      )
      expect(screen.getByLabelText('Avisos')).toBeOnTheScreen()
      expect(screen.queryByLabelText(/não lidos/)).toBeNull()
    })
  })
})
