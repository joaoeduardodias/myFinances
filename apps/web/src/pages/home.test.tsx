import { EMPTY_ONBOARDING_ANSWERS } from '@myfinances/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  HIDE_VALUES_STORAGE_KEY,
  HideValuesProvider,
} from '@/components/hide-values'
import { getAdvisor } from '@/http/advisor'
import { getProfile } from '@/http/auth'
import { type Connection, listConnections } from '@/http/connections'
import { type Dashboard, getDashboard, syncAll } from '@/http/dashboard'
import { listGoals } from '@/http/goals'
import {
  getProfileAnswers,
  type ProfileAnswersResponse,
  updateProfileAnswers,
} from '@/http/profile'
import { goalFixture } from '@/test/goal-fixtures'

import { Home } from './home'

vi.mock('@/http/dashboard', () => ({
  getDashboard: vi.fn(),
  syncAll: vi.fn(),
}))
vi.mock('@/http/auth', () => ({ getProfile: vi.fn() }))
vi.mock('@/http/connections', () => ({ listConnections: vi.fn() }))
vi.mock('@/http/advisor', () => ({
  getAdvisor: vi.fn(() => new Promise(() => {})),
  askAdvisor: vi.fn(),
  clearAdvisorChat: vi.fn(),
  acceptAdvisorGoal: vi.fn(),
  endAdvisorGoal: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/http/goals', () => ({ listGoals: vi.fn() }))
vi.mock('@/http/profile', () => ({
  getProfileAnswers: vi.fn(),
  updateProfileAnswers: vi.fn(),
  profileAnswersQueryKey: ['profile-answers'],
}))

const base: Dashboard = {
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
      refId: 'b1',
      description: 'Cartão Nubank',
      dueDate: '2026-10-28',
      amountCents: 180000,
    },
  ],
  payableTotalCents: 180000,
  availableCents: 70000,
  perDayCents: 4666,
  cardsMissingCycle: [],
  banks: {
    totalCents: 100940,
    groups: [
      {
        key: '237',
        kind: 'BANK',
        name: 'Bradesco',
        logoUrl: 'https://cdn.pluggy.ai/assets/connector-icons/203.svg',
        balanceCents: 55823,
        accounts: [
          {
            id: 'a1',
            name: 'Banco Bradesco',
            number: '00029484-5',
            balanceCents: 55823,
          },
          { id: 'a2', name: 'Poupança', number: null, balanceCents: 0 },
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
    ...Array.from({ length: 10 }, (_, i) => ({
      month: `2025-${String(i + 11).padStart(2, '0')}`,
      creditCents: 0,
      debitCents: 0,
      cardCents: 0,
    })),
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

const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString()

function connection(overrides: Partial<Connection> = {}): Connection {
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

function profileAnswers(
  over: Partial<ProfileAnswersResponse> = {},
): ProfileAnswersResponse {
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

function renderHome(
  data: Partial<Dashboard> = {},
  connections: Connection[] = [connection()],
  client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
) {
  vi.mocked(getDashboard).mockResolvedValue({ ...base, ...data })
  vi.mocked(listConnections).mockResolvedValue(connections)
  return render(
    <QueryClientProvider client={client}>
      <HideValuesProvider>
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      </HideValuesProvider>
    </QueryClientProvider>,
  )
}

describe('Home', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(syncAll).mockResolvedValue({ synced: 0 })
    vi.mocked(listConnections).mockResolvedValue([connection()])
    vi.mocked(getProfile).mockResolvedValue({
      user: { name: 'João Dias' },
    } as Awaited<ReturnType<typeof getProfile>>)
    vi.mocked(getAdvisor).mockReturnValue(new Promise(() => {}))
    vi.mocked(listGoals).mockResolvedValue({
      goals: [],
      freeSurplusCents: null,
    })
    vi.mocked(getProfileAnswers).mockResolvedValue(
      profileAnswers({ completedAt: '2026-10-01T12:00:00.000Z' }),
    )
  })

  it('invites to the onboarding until it is answered or dismissed', async () => {
    vi.mocked(getProfileAnswers).mockResolvedValue(profileAnswers())
    vi.mocked(updateProfileAnswers).mockResolvedValue(
      profileAnswers({ dismissedAt: '2026-10-05T12:00:00.000Z' }),
    )
    const user = userEvent.setup()
    renderHome()

    const card = await screen.findByRole('region', {
      name: 'Conte sobre você (2 min)',
    })
    expect(
      within(card).getByText(
        '4 perguntas rápidas sobre renda, família e prioridade ajustam sua reserva de emergência e as dicas do consultor.',
      ),
    ).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Começar' })).toHaveAttribute(
      'href',
      '/boas-vindas',
    )
    await user.click(within(card).getByRole('button', { name: 'Agora não' }))

    await waitFor(() =>
      expect(updateProfileAnswers).toHaveBeenCalledWith({ dismiss: true }),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'Conte sobre você (2 min)' }),
      ).toBeNull(),
    )
  })

  it('does not invite to the onboarding once it is completed', async () => {
    renderHome()
    await waitFor(() => expect(getProfileAnswers).toHaveBeenCalled())
    expect(
      screen.queryByRole('region', { name: 'Conte sobre você (2 min)' }),
    ).toBeNull()
  })

  it('shows what can be spent and the per-day line', async () => {
    renderHome()
    expect(await screen.findByText('R$ 700,00')).toBeInTheDocument()
    expect(
      screen.getByText('R$ 46,66/dia até Salário (05/11/2026)'),
    ).toBeInTheDocument()
  })

  it('shows the net worth and the month result', async () => {
    renderHome()
    const worth = await screen.findByRole('region', { name: 'Seu patrimônio' })
    expect(within(worth).getByText('R$ 2.500,00')).toBeInTheDocument()
    expect(within(worth).getByText('+R$ 3.350,00 este mês')).toHaveClass(
      'text-income',
    )
    expect(within(worth).getByText('Saldo em contas')).toBeInTheDocument()
    expect(within(worth).getByText('R$ 1.009,40')).toBeInTheDocument()
    expect(within(worth).getByText('Cartões')).toBeInTheDocument()
    expect(within(worth).getByText('R$ 4.885,39')).toBeInTheDocument()
    expect(within(worth).getByText('84% do limite usado')).toBeInTheDocument()
  })

  it('signs a negative month result with a minus', async () => {
    renderHome({
      flow: [
        ...base.flow.slice(0, -1),
        { month: '2026-10', creditCents: 0, debitCents: 20000, cardCents: 0 },
      ],
    })
    const worth = await screen.findByRole('region', { name: 'Seu patrimônio' })
    expect(within(worth).getByText('-R$ 200,00 este mês')).toHaveClass(
      'text-destructive',
    )
  })

  it('bank card links to the statement filtered by its accounts', async () => {
    renderHome()
    const accounts = await screen.findByRole('region', {
      name: 'Contas conectadas',
    })
    const bank = within(accounts).getByRole('link', { name: /Bradesco/ })
    expect(bank).toHaveAttribute(
      'href',
      '/transacoes?accountId=a1&accountId=a2',
    )
    expect(within(bank).getByText('R$ 558,23')).toHaveClass('text-income')
    expect(within(bank).getByText('2 contas')).toBeInTheDocument()
    const wallet = within(accounts).getByRole('link', { name: /Carteira/ })
    expect(wallet).toHaveAttribute('href', '/transacoes?accountId=w')
    expect(within(wallet).getByText('-R$ 10,00')).toHaveClass(
      'text-destructive',
    )
  })

  it('card links to the statement filtered by the card', async () => {
    renderHome()
    const accounts = await screen.findByRole('region', {
      name: 'Contas conectadas',
    })
    const card = within(accounts).getByRole('link', { name: /gold/ })
    expect(card).toHaveAttribute('href', '/transacoes?accountId=k2')
    const caixa = within(accounts).getByRole('link', { name: /CAIXA ELO/ })
    expect(within(caixa).getByText('R$ 4.233,73')).toHaveClass(
      'text-destructive',
    )
    expect(within(caixa).getByText('xxxx 0187')).toBeInTheDocument()
    expect(within(caixa).getByText('Limite R$ 5.000,00')).toBeInTheDocument()
  })

  it('hides the limit lines when no card has a limit', async () => {
    renderHome({
      cards: {
        ...base.cards,
        limitCents: null,
        limitUsedCents: 0,
        items: base.cards.items.map((item) => ({
          ...item,
          creditLimitCents: null,
        })),
      },
    })
    const worth = await screen.findByRole('region', { name: 'Seu patrimônio' })
    expect(within(worth).queryByText(/do limite usado/)).not.toBeInTheDocument()
    const accounts = screen.getByRole('region', { name: 'Contas conectadas' })
    expect(within(accounts).getByRole('link', { name: /gold/ })).toBeVisible()
    expect(within(accounts).queryByText(/^Limite /)).not.toBeInTheDocument()
  })

  it('greets with the first name', async () => {
    renderHome()
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /^(Bom dia|Boa tarde|Boa noite), João$/,
      }),
    ).toBeInTheDocument()
  })

  it('shows only the greeting while the profile is not loaded', async () => {
    vi.mocked(getProfile).mockReturnValue(new Promise(() => {}))
    renderHome()
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /^(Bom dia|Boa tarde|Boa noite)$/,
      }),
    ).toBeInTheDocument()
  })

  it('shows the connection status with the last sync', async () => {
    renderHome({}, [
      connection({ id: 'c1', lastSyncedAt: hoursAgo(5) }),
      connection({ id: 'c2', lastSyncedAt: hoursAgo(2) }),
    ])
    expect(
      await screen.findByText(
        '2 contas conectadas via Pluggy · sincronizado há 2 h',
      ),
    ).toBeInTheDocument()
  })

  it('links to connections when none is connected', async () => {
    renderHome({}, [])
    const link = await screen.findByRole('link', {
      name: 'Nenhuma conta conectada',
    })
    expect(link).toHaveAttribute('href', '/conexoes')
  })

  it('shows the attention notice when a connection has an error', async () => {
    renderHome({}, [connection({ lastError: 'boom' })])
    const link = await screen.findByRole('link', {
      name: 'Uma conexão precisa de atenção',
    })
    expect(link).toHaveAttribute('href', '/conexoes')
    expect(screen.queryByText(/via Pluggy/)).not.toBeInTheDocument()
  })

  it('shows elapsed days and how much can be spent per day', async () => {
    renderHome()
    const spend = await screen.findByRole('region', {
      name: 'Quanto posso gastar',
    })
    expect(within(spend).getByText('R$ 700,00')).toBeInTheDocument()
    expect(
      within(spend).getByText('Dias decorridos: 22/31'),
    ).toBeInTheDocument()
    expect(within(spend).getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '22',
    )
    expect(
      within(spend).getByText('R$ 46,66/dia até Salário (05/11/2026)'),
    ).toBeInTheDocument()
  })

  it('eye hides every money value on the page', async () => {
    localStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    vi.mocked(getAdvisor).mockResolvedValue({
      summary: {
        day: '2026-10-22',
        points: ['Sobra R$ 1.234,56 este mês'],
      },
      questionsAvailable: true,
      messages: [
        { role: 'USER', text: 'posso gastar R$ 300?', proposals: null },
        {
          role: 'ASSISTANT',
          text: 'Pode, sobram R$ 1.234,56.',
          proposals: [
            { kind: 'CATEGORY', category: 'Delivery', targetCents: 30000 },
          ],
        },
      ],
      profile: { household: null, dependentsCount: null, adviceStyle: null },
      goals: [
        {
          id: 'g1',
          target: { kind: 'CATEGORY', category: 'Mercado', targetCents: 80000 },
          startMonth: '2026-09',
          months: [
            { month: '2026-09', value: 70000, met: true, partial: false },
            { month: '2026-10', value: 45000, met: true, partial: true },
          ],
        },
      ],
    })
    const { container } = renderHome()
    await screen.findByRole('region', { name: 'Seu patrimônio' })
    await screen.findByText('Dias decorridos: 22/31')
    await screen.findByText('Sobra R$ ••••• este mês')
    expect(screen.getByText(/Mercado até R\$ •••••/)).toBeInTheDocument()
    expect(container.innerHTML).not.toMatch(/R\$\s?\d/)
    expect(container.textContent).not.toMatch(/R\$\s?\d/)
  })

  it('shows the month credits, debits and card purchases against the previous month', async () => {
    renderHome()
    const month = await screen.findByRole('region', {
      name: 'Movimento do mês',
    })
    expect(within(month).getByText('R$ 5.000,00')).toHaveClass('text-income')
    expect(within(month).getByText('R$ 1.200,00')).toHaveClass(
      'text-destructive',
    )
    expect(within(month).getByText('R$ 450,00')).toBeInTheDocument()
    // Crédito subindo é bom; débito subindo é ruim.
    expect(within(month).getByText('+25%')).toHaveClass('text-income')
    expect(within(month).getByText('+33%')).toHaveClass('text-destructive')
    expect(
      within(month).getByText('vs mês anterior (R$ 4.000,00)'),
    ).toBeInTheDocument()
    expect(within(month).getByText('R$ 3.350,00')).toHaveClass('text-income')
    expect(
      screen.getByRole('img', { name: /10\/2026 créditos R\$ 5\.000,00/ }),
    ).toBeInTheDocument()
  })

  it('lists payables with due label and type', async () => {
    renderHome({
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
    })
    const payables = await screen.findByRole('region', {
      name: 'Próximos compromissos',
    })
    expect(within(payables).getByText('R$ 1.818,33')).toHaveClass(
      'text-destructive',
    )
    const overdue = within(payables).getByRole('region', { name: 'Vencidas' })
    expect(within(overdue).getByText('vencida há 12 dias')).toHaveClass(
      'text-destructive',
    )
    expect(within(overdue).getByText('10/10')).toBeInTheDocument()
    expect(within(overdue).getByText('Fatura')).toBeInTheDocument()
    expect(
      within(overdue).getByRole('link', { name: /Fatura Caixa/ }),
    ).toHaveAttribute('href', '/cartoes/k1')
    const upcoming = within(payables).getByRole('region', { name: 'A vencer' })
    expect(within(upcoming).getByText('em 3 dias')).toBeInTheDocument()
    expect(within(upcoming).getByText('Recorrente')).toBeInTheDocument()
    expect(
      within(upcoming).getByRole('link', { name: /Aluguel/ }),
    ).toHaveAttribute('href', '/recorrentes')
  })

  it('says there is nothing to pay until the window end', async () => {
    renderHome({ payables: [], payableTotalCents: 0 })
    const payables = await screen.findByRole('region', {
      name: 'Próximos compromissos',
    })
    expect(
      within(payables).getByText('Nada a pagar até 05/11/2026.'),
    ).toBeInTheDocument()
  })

  it('paints a negative amount as destructive', async () => {
    renderHome({ availableCents: -5000 })
    const value = await screen.findByText('-R$ 50,00')
    expect(value).toHaveClass('text-destructive')
  })

  it('does not paint a positive amount as destructive', async () => {
    renderHome()
    expect(await screen.findByText('R$ 700,00')).not.toHaveClass(
      'text-destructive',
    )
  })

  it('warns when no income is configured and falls back to end of month', async () => {
    renderHome({
      noIncomeConfigured: true,
      nextIncome: null,
      windowEnd: '2026-10-31',
    })
    expect(
      await screen.findByText(/Confirme seu salário em/),
    ).toHaveTextContent(
      'Confirme seu salário em Recorrentes para a projeção ir até o próximo recebimento',
    )
    expect(screen.getByRole('link', { name: /Recorrentes/ })).toHaveAttribute(
      'href',
      '/recorrentes',
    )
    expect(
      screen.getByText('R$ 46,66/dia até o fim do mês (31/10/2026)'),
    ).toBeInTheDocument()
  })

  it('warns about cards missing a cycle', async () => {
    renderHome({ cardsMissingCycle: [{ id: 'c1', name: 'Nubank' }] })
    expect(
      await screen.findByRole('link', { name: /Cartões/ }),
    ).toHaveAttribute('href', '/cartoes')
  })

  it('shows empty states without accounts or cards', async () => {
    renderHome({
      banks: { totalCents: 0, groups: [] },
      cards: { totalCents: 0, limitCents: null, limitUsedCents: 0, items: [] },
    })
    expect(
      await screen.findByText('Nenhuma conta ou cartão para mostrar.'),
    ).toBeInTheDocument()
  })

  it('offers retry on error', async () => {
    vi.mocked(syncAll).mockReturnValue(new Promise(() => {}))
    vi.mocked(getDashboard).mockRejectedValueOnce(new Error('x'))
    const user = userEvent.setup()
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    vi.mocked(getDashboard).mockResolvedValue(base)
    await user.click(
      await screen.findByRole('button', { name: 'Tentar novamente' }),
    )
    expect(await screen.findByText('R$ 700,00')).toBeInTheDocument()
  })

  it('syncs once on mount and refetches when it ends', async () => {
    renderHome()
    await screen.findByText('R$ 700,00')
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(2))
    expect(syncAll).toHaveBeenCalledTimes(1)
  })

  it('refetches the advisor summary when the sync ends', async () => {
    let finishSync: (value: { synced: number }) => void = () => {}
    vi.mocked(syncAll).mockReturnValue(
      new Promise((resolve) => {
        finishSync = resolve
      }),
    )
    vi.mocked(getAdvisor).mockResolvedValue({
      summary: null,
      questionsAvailable: true,
      messages: [],
      goals: [],
      profile: { household: null, dependentsCount: null, adviceStyle: null },
    })
    renderHome()
    await waitFor(() => expect(getAdvisor).toHaveBeenCalledTimes(1))
    finishSync({ synced: 1 })
    await waitFor(() => expect(getAdvisor).toHaveBeenCalledTimes(2))
  })

  it('marks transactions, connections and the review stale when the sync ends', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    for (const key of ['transactions', 'connections', 'transaction-review']) {
      client.setQueryData([key, 'seed'], {})
    }
    renderHome({}, [connection()], client)
    await waitFor(() => expect(syncAll).toHaveBeenCalledTimes(1))
    await waitFor(() => {
      for (const key of ['transactions', 'transaction-review']) {
        expect(client.getQueryState([key, 'seed'])?.isInvalidated).toBe(true)
      }
    })
    expect(listConnections).toHaveBeenCalledTimes(2)
  })

  it('forces a sync from the button', async () => {
    const user = userEvent.setup()
    renderHome()
    await screen.findByText('R$ 700,00')
    await user.click(screen.getByRole('button', { name: 'Sincronizar' }))
    await waitFor(() => expect(syncAll).toHaveBeenCalledWith(true))
  })

  it('shows the three active goals with the nearest deadline, linking to Metas', async () => {
    vi.mocked(listGoals).mockResolvedValue({
      freeSurplusCents: null,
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
    renderHome()
    const card = await screen.findByRole('region', {
      name: 'Metas em andamento',
    })
    const items = within(card).getAllByRole('listitem')
    expect(items.map((i) => i.getAttribute('aria-label'))).toEqual([
      'Viagem',
      'Reserva',
      'Carro',
    ])
    expect(within(items[0]).getByText('50%')).toBeInTheDocument()
    expect(
      within(items[0]).getByText('R$ 600,00 de R$ 1.200,00'),
    ).toBeInTheDocument()
    expect(within(items[0]).getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '50',
    )
    expect(
      within(card).getByRole('link', { name: 'Ver metas' }),
    ).toHaveAttribute('href', '/metas')
  })

  it('hides the goals card without active goals', async () => {
    vi.mocked(listGoals).mockResolvedValue({
      freeSurplusCents: null,
      goals: [goalFixture({ status: 'COMPLETED' })],
    })
    renderHome()
    await screen.findByRole('region', { name: 'Seu patrimônio' })
    await waitFor(() => expect(listGoals).toHaveBeenCalled())
    expect(
      screen.queryByRole('region', { name: 'Metas em andamento' }),
    ).not.toBeInTheDocument()
  })

  it('eye hides the goal values', async () => {
    localStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    vi.mocked(listGoals).mockResolvedValue({
      freeSurplusCents: null,
      goals: [goalFixture()],
    })
    renderHome()
    const card = await screen.findByRole('region', {
      name: 'Metas em andamento',
    })
    expect(card.textContent).not.toMatch(/R\$\s?\d/)
    expect(within(card).getByText('40,5%')).toBeInTheDocument()
  })
})
