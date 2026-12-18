import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HTTPError } from 'ky'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  type Advisor,
  acceptAdvisorGoal,
  askAdvisor,
  clearAdvisorChat,
  commentSimulation,
  createSimulation,
  decideSimulation,
  getAdvisor,
  getAdvisorSuggestions,
  listSimulations,
  type PurchaseSimulation,
  setSimulationAlert,
} from '@/http/advisor'
import { updateProfileAnswers } from '@/http/profile'
import { listAccounts } from '@/http/transactions'

import { AdvisorPage } from './advisor'

vi.mock('@/http/advisor', () => ({
  getAdvisor: vi.fn(),
  askAdvisor: vi.fn(),
  clearAdvisorChat: vi.fn(),
  acceptAdvisorGoal: vi.fn(),
  endAdvisorGoal: vi.fn(),
  createSimulation: vi.fn(),
  listSimulations: vi.fn(),
  decideSimulation: vi.fn(),
  setSimulationAlert: vi.fn(),
  commentSimulation: vi.fn(),
  getAdvisorSuggestions: vi.fn(),
}))
vi.mock('@/http/transactions', () => ({ listAccounts: vi.fn() }))
vi.mock('@/http/profile', () => ({
  updateProfileAnswers: vi.fn(),
  profileAnswersQueryKey: ['profile-answers'],
  queriesUsingProfile: [['advisor'], ['category-limits'], ['reports']],
}))

const advisor: Advisor = {
  summary: null,
  questionsAvailable: true,
  messages: [],
  goals: [],
  profile: {
    household: 'PARTNER_SHARED_BILLS',
    dependentsCount: 1,
    adviceStyle: 'DIRECT',
  },
}

function simulation(
  extra: Partial<PurchaseSimulation> = {},
): PurchaseSimulation {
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

function setup({
  simulations = [] as PurchaseSimulation[],
  data = advisor,
} = {}) {
  vi.mocked(getAdvisor).mockResolvedValue(data)
  vi.mocked(listSimulations).mockResolvedValue({ simulations })
  vi.mocked(getAdvisorSuggestions).mockResolvedValue({
    suggestions: ['Como está minha saúde financeira?'],
  })
  vi.mocked(listAccounts).mockResolvedValue([
    { id: 'a1', name: 'Caixa', type: 'BANK' },
    { id: 'c1', name: 'Nubank', type: 'CREDIT' },
  ] as never)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AdvisorPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function fillCard(user = userEvent.setup()) {
  await user.type(await screen.findByLabelText('O que vai comprar'), 'TV')
  await user.type(screen.getByLabelText('Valor total'), '3.200,00')
  await user.selectOptions(screen.getByLabelText('Forma de pagamento'), 'CARD')
  await user.clear(screen.getByLabelText('Parcelas'))
  await user.type(screen.getByLabelText('Parcelas'), '10')
  return user
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('AdvisorPage: simulação', () => {
  it('shows field errors and does not submit', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(await screen.findByRole('button', { name: 'Simular' }))

    expect(
      await screen.findByText('Informe o que vai comprar.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Informe um valor maior que zero.'),
    ).toBeInTheDocument()
    expect(createSimulation).not.toHaveBeenCalled()
  })

  it('submits and shows both scenarios', async () => {
    setup()
    vi.mocked(createSimulation).mockResolvedValue({ simulation: simulation() })
    const user = await fillCard()

    await user.click(screen.getByRole('button', { name: 'Simular' }))

    expect(createSimulation).toHaveBeenCalledWith({
      description: 'TV',
      totalCents: 320_000,
      installments: 10,
      paymentMethod: 'CARD',
    })
    const card = await screen.findByRole('article', { name: 'TV' })
    expect(
      within(card).getByText(/R\$\s500,00 → R\$\s180,00/),
    ).toBeInTheDocument()
    expect(
      within(card).getByText(/R\$\s1\.000,00 → R\$\s680,00/),
    ).toBeInTheDocument()
    expect(within(card).getByText(/10x de R\$\s320,00/)).toBeInTheDocument()
    expect(
      within(card).getByText(
        'Juntando a sobra típica, dá em 4 meses (abril de 2027).',
      ),
    ).toBeInTheDocument()
  })

  it('shows the no-history text when typical surplus is null', async () => {
    setup({
      simulations: [
        simulation({
          result: { ...simulation().result, typicalSurplus: null, wait: null },
        }),
      ],
    })
    expect(
      await screen.findByText('Sem meses suficientes para a sobra típica.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Com a sobra atual não dá para juntar.'),
    ).toBeInTheDocument()
  })

  it('says it already fits when wait is 0 months', async () => {
    setup({
      simulations: [
        simulation({
          result: {
            ...simulation().result,
            wait: { months: 0, month: '2026-12' },
          },
        }),
      ],
    })
    expect(
      await screen.findByText('Já cabe no "Quanto posso gastar".'),
    ).toBeInTheDocument()
  })

  it('waiting turns on the alert', async () => {
    const user = userEvent.setup()
    setup({ simulations: [simulation()] })
    vi.mocked(decideSimulation).mockResolvedValue({
      simulation: simulation({ decision: 'WAITING', alertActive: true }),
    })

    await user.click(await screen.findByRole('button', { name: 'Vou esperar' }))

    expect(decideSimulation).toHaveBeenCalledWith('s1', 'WAITING', undefined)
    expect(
      await screen.findByRole('button', { name: 'Desligar alerta' }),
    ).toBeInTheDocument()
  })

  it('saves the alert without deciding', async () => {
    const user = userEvent.setup()
    setup({ simulations: [simulation()] })
    vi.mocked(setSimulationAlert).mockResolvedValue({
      simulation: simulation({ alertActive: true }),
    })

    await user.click(
      await screen.findByRole('button', { name: 'Salvar alerta' }),
    )

    expect(setSimulationAlert).toHaveBeenCalledWith('s1', true)
    expect(
      await screen.findByRole('button', { name: 'Desligar alerta' }),
    ).toBeInTheDocument()
  })

  it('a booklet bought asks before creating the recurrence', async () => {
    const user = userEvent.setup()
    const booklet = simulation({
      paymentMethod: 'BOOKLET',
      installments: 12,
      firstDueDate: '2027-01-07',
      totalCents: 300_000,
      result: { ...simulation().result, installmentCents: 25_000 },
    })
    setup({ simulations: [booklet] })
    vi.mocked(decideSimulation).mockResolvedValue({
      simulation: { ...booklet, decision: 'BOUGHT', recurrenceId: 'r1' },
    })

    await user.click(await screen.findByRole('button', { name: 'Comprei' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(
      within(dialog).getByText(
        /Criar o recorrente de 12 parcelas de R\$\s250,00\?/,
      ),
    ).toBeInTheDocument()
    await user.selectOptions(
      within(dialog).getByLabelText('Conta (opcional)'),
      'a1',
    )
    expect(within(dialog).queryByRole('option', { name: 'Nubank' })).toBeNull()
    await user.click(
      within(dialog).getByRole('button', { name: 'Criar e registrar' }),
    )

    expect(decideSimulation).toHaveBeenCalledWith('s1', 'BOUGHT', 'a1')
    expect(
      await screen.findByText(
        'Compra registrada. Recorrente de 12 parcelas criado.',
      ),
    ).toBeInTheDocument()
  })

  it('a card bought registers without asking', async () => {
    const user = userEvent.setup()
    setup({ simulations: [simulation()] })
    vi.mocked(decideSimulation).mockResolvedValue({
      simulation: simulation({ decision: 'BOUGHT' }),
    })

    await user.click(await screen.findByRole('button', { name: 'Comprei' }))

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(decideSimulation).toHaveBeenCalledWith('s1', 'BOUGHT', undefined)
    expect(await screen.findByText('Compra registrada.')).toBeInTheDocument()
  })

  it('shows the API conflict message', async () => {
    const user = userEvent.setup()
    setup({ simulations: [simulation()] })
    const response = new Response(
      JSON.stringify({ message: 'A compra já foi registrada.' }),
      { status: 409 },
    )
    vi.mocked(decideSimulation).mockRejectedValue(
      new HTTPError(response, new Request('http://x'), {} as never),
    )

    await user.click(await screen.findByRole('button', { name: 'Comprei' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A compra já foi registrada.',
    )
  })

  it('the comment button shows the comment', async () => {
    const user = userEvent.setup()
    setup({ simulations: [simulation()] })
    vi.mocked(commentSimulation).mockResolvedValue({
      comment: 'Cabe, mas aperta.',
    })

    await user.click(
      await screen.findByRole('button', { name: 'Comentário do consultor' }),
    )

    expect(await screen.findByText('Cabe, mas aperta.')).toBeInTheDocument()
  })

  it('shows unavailable when the comment is null', async () => {
    const user = userEvent.setup()
    setup({ simulations: [simulation()] })
    vi.mocked(commentSimulation).mockResolvedValue({ comment: null })

    await user.click(
      await screen.findByRole('button', { name: 'Comentário do consultor' }),
    )

    expect(
      await screen.findByText('Comentário indisponível no momento.'),
    ).toBeInTheDocument()
  })

  it('shows a stored comment without calling the API', async () => {
    setup({ simulations: [simulation({ comment: 'Já comentado.' })] })
    expect(await screen.findByText('Já comentado.')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Comentário do consultor' }),
    ).toBeNull()
  })
})

describe('AdvisorPage: perfil e sugestões', () => {
  it('shows the saved advice style checked', async () => {
    setup()
    const group = await screen.findByRole('group', {
      name: 'Como prefere os conselhos?',
    })
    expect(
      within(group).getByRole('radio', { name: /Direto e estratégico/ }),
    ).toBeChecked()
    expect(
      within(group).getByRole('radio', { name: /Educativo e cauteloso/ }),
    ).not.toBeChecked()
  })

  it('saves the other style and confirms it', async () => {
    const user = userEvent.setup()
    vi.mocked(updateProfileAnswers).mockResolvedValue({} as never)
    setup()
    // The server returns the saved style on the refetch that follows.
    vi.mocked(getAdvisor).mockResolvedValue({
      ...advisor,
      profile: { ...advisor.profile, adviceStyle: 'EDUCATIONAL' },
    })
    await user.click(
      await screen.findByRole('radio', { name: /Educativo e cauteloso/ }),
    )
    expect(updateProfileAnswers).toHaveBeenCalledWith({
      adviceStyle: 'EDUCATIONAL',
    })
    expect(
      await screen.findByText('Estilo de conselho salvo.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('radio', { name: /Educativo e cauteloso/ }),
    ).toBeChecked()
  })

  it('restores the previous style when saving fails', async () => {
    const user = userEvent.setup()
    vi.mocked(updateProfileAnswers).mockRejectedValue(new Error('down'))
    setup()
    await user.click(
      await screen.findByRole('radio', { name: /Educativo e cauteloso/ }),
    )
    expect(
      await screen.findByText(
        'Não foi possível salvar o estilo. Tente novamente.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('radio', { name: /Direto e estratégico/ }),
    ).toBeChecked()
  })

  it('disables the choice while saving', async () => {
    const user = userEvent.setup()
    vi.mocked(updateProfileAnswers).mockReturnValue(new Promise(() => {}))
    setup()
    await user.click(
      await screen.findByRole('radio', { name: /Educativo e cauteloso/ }),
    )
    expect(
      screen.getByRole('radio', { name: /Direto e estratégico/ }),
    ).toBeDisabled()
  })

  it('shows the family and the advice style from the onboarding', async () => {
    setup()
    expect(
      await screen.findByText('Casado(a), 1 dependente'),
    ).toBeInTheDocument()
    expect(screen.getByText('Estilo: direto')).toBeInTheDocument()
  })

  it('adjusting the profile opens the family step of the onboarding', async () => {
    setup()
    expect(
      await screen.findByRole('link', { name: 'Ajustar' }),
    ).toHaveAttribute('href', '/boas-vindas?etapa=3')
  })

  it('a suggestion sends the question to the chat', async () => {
    const user = userEvent.setup()
    setup()
    vi.mocked(askAdvisor).mockResolvedValue({ answer: 'Boa.', proposals: [] })

    await user.click(
      await screen.findByRole('button', {
        name: 'Como está minha saúde financeira?',
      }),
    )

    expect(askAdvisor).toHaveBeenCalledWith('Como está minha saúde financeira?')
    expect(await screen.findByText('Boa.')).toBeInTheDocument()
  })

  it('"Posso comprar…?" focuses the purchase form', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(
      await screen.findByRole('button', { name: 'Posso comprar…?' }),
    )
    expect(screen.getByLabelText('O que vai comprar')).toHaveFocus()
  })
})

const withSummary: Advisor = {
  ...advisor,
  summary: { day: '2026-10-29', points: ['Mercado subiu 20%'] },
}

const withChat: Advisor = {
  ...withSummary,
  messages: [
    { role: 'USER', text: 'como estou?', proposals: null },
    {
      role: 'ASSISTANT',
      text: 'Atenção: Delivery subiu.',
      proposals: [
        { kind: 'CATEGORY', category: 'Delivery', targetCents: 30000 },
      ],
    },
  ],
}

const deliveryGoal = {
  id: 'g1',
  target: {
    kind: 'CATEGORY' as const,
    category: 'Delivery',
    targetCents: 30000,
  },
  startMonth: '2026-08',
  months: [{ month: '2026-10', value: 12000, met: true, partial: true }],
}

// Moved from advisor-card.test.tsx: the chat left the home card for this page.
describe('AdvisorPage: chat', () => {
  const setupChat = (data: Advisor) => setup({ data })
  it('mostra a conversa guardada', async () => {
    setupChat(withChat)
    expect(await screen.findByText('como estou?')).toBeInTheDocument()
    expect(screen.getByText('Atenção: Delivery subiu.')).toBeInTheDocument()
  })

  it('pergunta, limpa o campo e acrescenta pergunta e resposta à conversa', async () => {
    setupChat(withChat)
    vi.mocked(askAdvisor).mockResolvedValue({
      answer: 'Corte R$ 200.',
      proposals: [],
    })
    const input = await screen.findByLabelText('Pergunte ao consultor')
    await userEvent.type(input, 'e o que corto?')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByText('Corte R$ 200.')).toBeInTheDocument()
    expect(screen.getByText('e o que corto?')).toBeInTheDocument()
    expect(screen.getByText('como estou?')).toBeInTheDocument()
    expect(input).toHaveValue('')
    expect(askAdvisor).toHaveBeenCalledWith('e o que corto?')
  })

  it('Enter envia e Shift+Enter quebra a linha', async () => {
    setupChat(withSummary)
    vi.mocked(askAdvisor).mockResolvedValue({ answer: 'ok', proposals: [] })
    const input = await screen.findByLabelText('Pergunte ao consultor')
    await userEvent.type(input, 'linha 1{Shift>}{Enter}{/Shift}linha 2{Enter}')
    expect(askAdvisor).toHaveBeenCalledWith('linha 1\nlinha 2')
  })

  it('answer null avisa e mantém a pergunta para tentar de novo', async () => {
    setupChat(withSummary)
    vi.mocked(askAdvisor).mockResolvedValue({ answer: null, proposals: [] })
    const input = await screen.findByLabelText('Pergunte ao consultor')
    await userEvent.type(input, 'oi?')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(
      await screen.findByText('Não consegui responder agora. Tente de novo.'),
    ).toBeInTheDocument()
    expect(input).toHaveValue('oi?')
  })

  it('Nova conversa apaga a conversa', async () => {
    setupChat(withChat)
    vi.mocked(clearAdvisorChat).mockResolvedValue(undefined)
    await userEvent.click(
      await screen.findByRole('button', { name: 'Nova conversa' }),
    )
    expect(clearAdvisorChat).toHaveBeenCalled()
    expect(screen.queryByText('como estou?')).not.toBeInTheDocument()
  })

  it('sem conversa não mostra Nova conversa', async () => {
    setupChat(withSummary)
    await screen.findByLabelText('Pergunte ao consultor')
    expect(
      screen.queryByRole('button', { name: 'Nova conversa' }),
    ).not.toBeInTheDocument()
  })

  it('questionsAvailable false desabilita o campo', async () => {
    setupChat({ ...withSummary, questionsAvailable: false })
    expect(await screen.findByLabelText('Pergunte ao consultor')).toBeDisabled()
    expect(
      screen.getByText('Perguntas indisponíveis no momento.'),
    ).toBeInTheDocument()
  })

  it('não envia pergunta vazia', async () => {
    setupChat(withSummary)
    await screen.findByLabelText('Pergunte ao consultor')
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('não envia pergunta só com espaços (Enter)', async () => {
    setupChat(withSummary)
    const input = await screen.findByLabelText('Pergunte ao consultor')
    await userEvent.type(input, '   {Enter}')
    expect(askAdvisor).not.toHaveBeenCalled()
  })

  it('conversa vazia sugere perguntas que enviam ao clicar', async () => {
    setupChat(withSummary)
    vi.mocked(askAdvisor).mockResolvedValue({ answer: 'ok', proposals: [] })
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Como está minha saúde financeira?',
      }),
    )
    expect(askAdvisor).toHaveBeenCalledWith('Como está minha saúde financeira?')
  })

  it('aceitar meta proposta chama a API e mostra como aceita', async () => {
    setupChat(withChat)
    vi.mocked(acceptAdvisorGoal).mockResolvedValue({ id: 'g1' })
    vi.mocked(getAdvisor).mockResolvedValue({
      ...withChat,
      goals: [deliveryGoal],
    })
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Aceitar meta: Delivery até R$ 300,00 por mês',
      }),
    )
    expect(acceptAdvisorGoal).toHaveBeenCalledWith({
      kind: 'CATEGORY',
      category: 'Delivery',
      targetCents: 30000,
    })
    expect(await screen.findByText('Meta aceita')).toBeInTheDocument()
  })
})
