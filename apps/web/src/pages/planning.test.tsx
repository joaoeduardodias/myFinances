import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type Dashboard, getDashboard } from '@/http/dashboard'
import {
  type CategoryLimit,
  type CategoryLimits,
  declineCategoryLimit,
  getCategoryLimits,
  setCategoryLimit,
} from '@/http/limits'

import { PlanningPage } from './planning'

vi.mock('@/http/limits', () => ({
  getCategoryLimits: vi.fn(),
  setCategoryLimit: vi.fn(),
  declineCategoryLimit: vi.fn(),
}))
vi.mock('@/http/dashboard', () => ({ getDashboard: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const limit = (over: Partial<CategoryLimit>): CategoryLimit => ({
  category: 'Mercado',
  status: 'NEW',
  limitCents: null,
  proposedCents: null,
  spentCents: 0,
  ...over,
})

const LIMITS: CategoryLimit[] = [
  limit({ category: 'Mercado', proposedCents: 80000, spentCents: 30000 }),
  limit({ category: 'Delivery', proposedCents: 20000, spentCents: 10000 }),
  limit({
    category: 'Lazer',
    status: 'ACTIVE',
    limitCents: 50000,
    proposedCents: 60000,
    spentCents: 25000,
  }),
  limit({ category: 'Saúde', status: 'ACTIVE', limitCents: 40000 }),
  limit({ category: 'Viagem' }),
  limit({ category: 'Pets', status: 'DECLINED', spentCents: 500 }),
]

const DASHBOARD = {
  today: '2026-10-05',
  nextIncome: {
    recurrenceId: 'salary',
    description: 'Salário',
    date: '2026-10-30',
    amountCents: 500000,
  },
  windowEnd: '2026-10-30',
  noIncomeConfigured: false,
  payables: [
    {
      kind: 'RECURRENCE',
      refId: 'rent',
      description: 'Aluguel',
      dueDate: '2026-10-20',
      amountCents: 150000,
    },
    {
      kind: 'BILL',
      refId: 'card:2026-10-10',
      description: 'Fatura Nubank',
      dueDate: '2026-10-10',
      amountCents: 80000,
    },
  ],
  availableCents: 123400,
} as unknown as Dashboard

function renderPage(
  limits: CategoryLimit[] = LIMITS,
  over: Partial<CategoryLimits> = {},
) {
  vi.mocked(getCategoryLimits).mockResolvedValue({
    month: '2026-10',
    limits,
    plannedIncomeCents: 500000,
    debtInstallmentsCents: 100000,
    daysElapsed: 5,
    daysInMonth: 31,
    reserve: {
      savedCents: 1_000_000,
      targetMonths: 8,
      targetCents: 1_600_000,
      missingCents: 600_000,
    },
    ...over,
  })
  vi.mocked(getDashboard).mockResolvedValue(DASHBOARD)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PlanningPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('PlanningPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(setCategoryLimit).mockResolvedValue(undefined)
    vi.mocked(declineCategoryLimit).mockResolvedValue(undefined)
  })

  it('shows how far the emergency reserve is from the target', async () => {
    renderPage()
    const card = await screen.findByRole('region', {
      name: 'Reserva de emergência',
    })
    expect(within(card).getByText('R$ 10.000,00')).toBeInTheDocument()
    expect(
      within(card).getByText('Alvo: R$ 16.000,00 (8 meses do essencial)'),
    ).toBeInTheDocument()
    expect(within(card).getByText('Faltam R$ 6.000,00')).toBeInTheDocument()
  })

  it('says the reserve is complete when nothing is missing', async () => {
    renderPage(LIMITS, {
      reserve: {
        savedCents: 2_000_000,
        targetMonths: 6,
        targetCents: 1_200_000,
        missingCents: 0,
      },
    })
    const card = await screen.findByRole('region', {
      name: 'Reserva de emergência',
    })
    expect(within(card).getByText('Reserva completa')).toBeInTheDocument()
  })

  it('explains the reserve without essential spending', async () => {
    renderPage(LIMITS, {
      reserve: {
        savedCents: 0,
        targetMonths: 6,
        targetCents: null,
        missingCents: null,
      },
    })
    const card = await screen.findByRole('region', {
      name: 'Reserva de emergência',
    })
    expect(
      within(card).getByText('Sem gasto essencial nos últimos 6 meses'),
    ).toBeInTheDocument()
  })

  it('accepts a proposal with the proposed amount', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Aceitar Mercado' }),
    )
    await waitFor(() =>
      expect(setCategoryLimit).toHaveBeenCalledWith('Mercado', 80000),
    )
  })

  it('declines a proposal', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Recusar Delivery' }),
    )
    await waitFor(() =>
      expect(declineCategoryLimit).toHaveBeenCalledWith('Delivery'),
    )
  })

  it('keeps the current limit on a review', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('Sugestão: R$ 600,00')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Manter Lazer' }))
    await waitFor(() =>
      expect(setCategoryLimit).toHaveBeenCalledWith('Lazer', 50000),
    )
  })

  it('uses the suggested amount on a review', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Usar Lazer' }))
    await waitFor(() =>
      expect(setCategoryLimit).toHaveBeenCalledWith('Lazer', 60000),
    )
  })

  it('shows texts for rows without proposal and declined', async () => {
    renderPage()
    expect(await screen.findByText('Sem histórico')).toBeInTheDocument()
    expect(screen.getByText('Sem limite')).toBeInTheDocument()
  })

  it('saves the amount typed in the dialog', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Ajustar Saúde' }),
    )
    const input = screen.getByLabelText('Limite (R$)')
    await user.clear(input)
    await user.type(input, '12,50')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(setCategoryLimit).toHaveBeenCalledWith('Saúde', 1250),
    )
  })

  it('prefills the dialog with the current limit or the proposal', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Ajustar Saúde' }),
    )
    expect(screen.getByLabelText('Limite (R$)')).toHaveValue('400,00')
  })

  it('prefills the dialog with the proposal on a new row', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Ajustar Mercado' }),
    )
    expect(screen.getByLabelText('Limite (R$)')).toHaveValue('800,00')
  })

  it('leaves the dialog empty without limit or proposal', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Definir Viagem' }),
    )
    expect(screen.getByLabelText('Limite (R$)')).toHaveValue('')
  })

  it('disables save for an invalid amount', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Definir Viagem' }),
    )
    await user.type(screen.getByLabelText('Limite (R$)'), 'abc')
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled()
  })

  it('removes an active limit', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Remover Saúde' }),
    )
    await waitFor(() =>
      expect(declineCategoryLimit).toHaveBeenCalledWith('Saúde'),
    )
  })

  it('sorts active limits and suggestions by spent amount', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('Mercado')
    const names = (label: string) =>
      within(screen.getByRole('table', { name: label }))
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[0]?.textContent)
    const sortBy = (label: string) =>
      user.click(
        within(screen.getByRole('table', { name: label })).getByRole('button', {
          name: 'Gasto no mês',
        }),
      )

    await sortBy('Tetos ativos')
    expect(names('Tetos ativos')).toEqual(['Saúde', 'Lazer'])
    await sortBy('Tetos ativos')
    expect(names('Tetos ativos')).toEqual(['Lazer', 'Saúde'])

    await sortBy('Sugestões')
    expect(names('Sugestões')[0]).toBe('Viagem')
    expect(names('Sugestões').at(-1)).toBe('Mercado')
    await sortBy('Sugestões')
    expect(names('Sugestões')[0]).toBe('Mercado')
  })

  it('shows the planned income, the budget and the free margin', async () => {
    renderPage()
    const summary = await screen.findByRole('region', { name: 'Resumo do mês' })
    // Budget: active limits (500 + 400) + installments (1.000).
    expect(within(summary).getByText('R$ 5.000,00')).toBeInTheDocument()
    expect(within(summary).getByText('R$ 1.900,00')).toBeInTheDocument()
    expect(within(summary).getByText('R$ 3.100,00')).toBeInTheDocument()
    expect(within(summary).getByText('Dia 5 de 31')).toBeInTheDocument()
    expect(within(summary).getByText('28% dos tetos gasto')).toBeInTheDocument()
  })

  it('shows what is missing when the margin is negative', async () => {
    renderPage(LIMITS, { plannedIncomeCents: 100000 })
    const summary = await screen.findByRole('region', { name: 'Resumo do mês' })
    expect(within(summary).getByText('Faltam R$ 900,00')).toBeInTheDocument()
  })

  it('asks for the salary without incoming recurrences and hides the margin', async () => {
    renderPage(LIMITS, { plannedIncomeCents: null })
    const summary = await screen.findByRole('region', { name: 'Resumo do mês' })
    expect(
      within(summary).getByText('Cadastre o salário em Recorrentes'),
    ).toBeInTheDocument()
    expect(within(summary).queryByText('Margem livre')).not.toBeInTheDocument()
  })

  it('warns about a category spending ahead of the month', async () => {
    renderPage()
    expect(
      await screen.findByText('Ritmo alto para o dia 5'),
    ).toBeInTheDocument()
  })

  it('shows how much passed the limit', async () => {
    renderPage([
      limit({
        category: 'Lazer',
        status: 'ACTIVE',
        limitCents: 50000,
        spentCents: 60000,
      }),
    ])
    expect(await screen.findByText('Passou R$ 100,00')).toBeInTheDocument()
  })

  it('lists the due items until the next income, in date order', async () => {
    renderPage()
    const timeline = await screen.findByRole('region', { name: 'Cronograma' })
    const items = within(timeline)
      .getAllByRole('listitem')
      .map((li) => li.textContent)
    expect(items[0]).toContain('Fatura Nubank')
    expect(items[1]).toContain('Aluguel')
    expect(items[2]).toContain('Salário')
    expect(within(timeline).getByText('R$ 1.234,00')).toBeInTheDocument()
    expect(
      within(timeline).getByRole('link', { name: 'Ver dívidas' }),
    ).toHaveAttribute('href', '/patrimonio')
  })
})
