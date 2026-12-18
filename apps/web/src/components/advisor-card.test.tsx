import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type Advisor, endAdvisorGoal, getAdvisor } from '@/http/advisor'

import { AdvisorCard } from './advisor-card'

vi.mock('@/http/advisor', () => ({
  getAdvisor: vi.fn(),
  askAdvisor: vi.fn(),
  clearAdvisorChat: vi.fn(),
  acceptAdvisorGoal: vi.fn(),
  endAdvisorGoal: vi.fn(),
}))

function setup(advisor: Advisor) {
  vi.mocked(getAdvisor).mockResolvedValue(advisor)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AdvisorCard today="2026-10-29" />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const withSummary: Advisor = {
  summary: { day: '2026-10-29', points: ['Mercado subiu 20%', 'Sobra R$ 300'] },
  questionsAvailable: true,
  messages: [],
  goals: [],
  profile: { household: null, dependentsCount: null, adviceStyle: null },
}

const deliveryGoal = {
  id: 'g1',
  target: {
    kind: 'CATEGORY' as const,
    category: 'Delivery',
    targetCents: 30000,
  },
  startMonth: '2026-08',
  months: [
    { month: '2026-08', value: 42000, met: false, partial: false },
    { month: '2026-09', value: 25000, met: true, partial: false },
    { month: '2026-10', value: 12000, met: true, partial: true },
  ],
}

beforeEach(() => vi.clearAllMocks())

describe('AdvisorCard', () => {
  it('lista os pontos do resumo', async () => {
    setup(withSummary)
    expect(await screen.findByText('Mercado subiu 20%')).toBeInTheDocument()
    expect(screen.getByText('Sobra R$ 300')).toBeInTheDocument()
    expect(screen.queryByText(/Atualizado em/)).not.toBeInTheDocument()
  })

  it('mostra a data quando o resumo não é de hoje', async () => {
    setup({
      ...withSummary,
      summary: { day: '2026-10-27', points: ['Ponto'] },
    })
    expect(await screen.findByText('Atualizado em 27/10')).toBeInTheDocument()
  })

  it('sem resumo, mostra o texto de vazio', async () => {
    setup({
      summary: null,
      questionsAvailable: true,
      messages: [],
      goals: [],
      profile: { household: null, dependentsCount: null, adviceStyle: null },
    })
    expect(
      await screen.findByText(
        'O resumo aparece depois da próxima sincronização.',
      ),
    ).toBeInTheDocument()
  })

  it('links to the advisor page instead of holding the chat', async () => {
    setup(withSummary)
    expect(
      await screen.findByRole('link', { name: 'Abrir consultor' }),
    ).toHaveAttribute('href', '/consultor')
    expect(
      screen.queryByLabelText('Pergunte ao consultor'),
    ).not.toBeInTheDocument()
  })

  it('lista metas com o mês atual e o histórico, e encerra', async () => {
    setup({ ...withSummary, goals: [deliveryGoal] })
    expect(
      await screen.findByText('Delivery até R$ 300,00 por mês'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('R$ 120,00 de R$ 300,00 neste mês'),
    ).toBeInTheDocument()
    expect(
      screen.getByLabelText('agosto de 2026: estourou (R$ 420,00)'),
    ).toBeInTheDocument()
    expect(
      screen.getByLabelText('setembro de 2026: cumpriu (R$ 250,00)'),
    ).toBeInTheDocument()
    vi.mocked(endAdvisorGoal).mockResolvedValue(undefined)
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Encerrar meta Delivery até R$ 300,00 por mês',
      }),
    )
    expect(endAdvisorGoal).toHaveBeenCalledWith('g1')
  })

  it('meta de sobra mostra a % do mês', async () => {
    setup({
      ...withSummary,
      goals: [
        {
          id: 'g2',
          target: { kind: 'SAVINGS', targetPercent: 20 },
          startMonth: '2026-10',
          months: [{ month: '2026-10', value: 12, met: false, partial: true }],
        },
      ],
    })
    expect(await screen.findByText('Guardar 20% da renda')).toBeInTheDocument()
    expect(
      screen.getByText('12% guardado neste mês, até agora'),
    ).toBeInTheDocument()
  })
})
