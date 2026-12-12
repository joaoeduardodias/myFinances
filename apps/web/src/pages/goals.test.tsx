import { formatBRL } from '@myfinances/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { listGoals, type SavingsGoal, updateGoal } from '@/http/goals'
import { goalFixture, inMonths } from '@/test/goal-fixtures'

import { GoalsPage } from './goals'

vi.mock('@/http/goals', () => ({ listGoals: vi.fn(), updateGoal: vi.fn() }))

function setup(goals: SavingsGoal[], freeSurplusCents: number | null = null) {
  vi.mocked(listGoals).mockResolvedValue({ goals, freeSurplusCents })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <GoalsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const listed = async () =>
  (await screen.findAllByRole('listitem')).map((item) =>
    item.getAttribute('aria-label'),
  )

beforeEach(() => vi.clearAllMocks())

describe('GoalsPage', () => {
  it('says there is no goal yet and offers to create one', async () => {
    setup([])
    expect(
      await screen.findByText('Nenhuma meta ainda. Crie a primeira.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nova meta' })).toHaveAttribute(
      'href',
      '/metas/nova',
    )
  })

  it('sums the goals in progress and shows each card', async () => {
    setup([
      goalFixture(),
      goalFixture({
        id: 'g2',
        name: 'Reserva',
        category: 'RESERVE',
        targetCents: 200_000,
        savedCents: 51_400,
        monthlyCents: 5_000,
        mode: 'LINKED',
        sources: [
          {
            kind: 'ACCOUNT',
            id: 'a',
            name: 'Poupança Caixa',
            balanceCents: 51_400,
          },
        ],
      }),
    ])

    const summary = await screen.findByRole('region', {
      name: 'Resumo das metas',
    })
    expect(within(summary).getByText(formatBRL(100_000))).toBeInTheDocument()
    expect(
      within(summary).getByText(`de ${formatBRL(320_000)}`),
    ).toBeInTheDocument()
    expect(
      within(summary).getByText(`${formatBRL(15_000)}/mês`),
    ).toBeInTheDocument()

    const card = screen.getByRole('listitem', { name: 'Viagem Japão' })
    expect(within(card).getByText('Viagens & Lazer')).toBeInTheDocument()
    expect(within(card).getByText('40,5%')).toBeInTheDocument()
    expect(within(card).getByText('À mão')).toBeInTheDocument()
    expect(within(card).getByRole('link')).toHaveAttribute('href', '/metas/g1')
    expect(
      within(screen.getByRole('listitem', { name: 'Reserva' })).getByText(
        'Poupança Caixa',
      ),
    ).toBeInTheDocument()
  })

  it('filters by term, completed and archived; a goal without deadline only shows in Todas', async () => {
    const user = userEvent.setup()
    setup([
      goalFixture({ id: 'short', name: 'Curta', deadlineMonth: inMonths(6) }),
      goalFixture({ id: 'mid', name: 'Média', deadlineMonth: inMonths(24) }),
      goalFixture({ id: 'long', name: 'Longa', deadlineMonth: inMonths(48) }),
      goalFixture({ id: 'none', name: 'Sem prazo' }),
      goalFixture({
        id: 'done',
        name: 'Notebook',
        status: 'COMPLETED',
        completedAt: '2026-09-10T12:00:00.000Z',
      }),
      goalFixture({ id: 'old', name: 'Antiga', status: 'ARCHIVED' }),
    ])

    expect(await listed()).toEqual(['Curta', 'Média', 'Longa', 'Sem prazo'])
    await user.click(screen.getByRole('button', { name: 'Curto prazo' }))
    expect(await listed()).toEqual(['Curta'])
    await user.click(screen.getByRole('button', { name: 'Médio prazo' }))
    expect(await listed()).toEqual(['Média'])
    await user.click(screen.getByRole('button', { name: 'Longo prazo' }))
    expect(await listed()).toEqual(['Longa'])
    await user.click(screen.getByRole('button', { name: 'Concluídas' }))
    expect(await listed()).toEqual(['Notebook'])
    expect(screen.getByText('Concluída em set/2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Arquivadas' }))
    expect(await listed()).toEqual(['Antiga'])
  })

  it('suggests more for the behind goal and applies it', async () => {
    const user = userEvent.setup()
    vi.mocked(updateGoal).mockResolvedValue(undefined)
    // 71.400 missing in 6 months needs 11.900/month; it plans 10.000.
    setup([goalFixture({ deadlineMonth: inMonths(6) })], 50_000)

    const suggestion = await screen.findByRole('region', {
      name: 'Sugestão de aporte',
    })
    expect(
      within(suggestion).getByText(
        `Some ${formatBRL(1_900)} por mês em Viagem Japão para chegar no prazo.`,
      ),
    ).toBeInTheDocument()
    await user.click(
      within(suggestion).getByRole('button', { name: 'Aplicar' }),
    )

    expect(updateGoal).toHaveBeenCalledWith('g1', { monthlyCents: 11_900 })
  })

  it('shows an error with retry', async () => {
    vi.mocked(listGoals).mockRejectedValue(new Error('offline'))
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <GoalsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(
      await screen.findByText('Não foi possível carregar as metas.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    ).toBeInTheDocument()
  })
})
