import type {
  CategoryLimit,
  CategoryLimits,
} from '@myfinances/core/http/limits'
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router } from 'expo-router'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { PlanningScreen } from './planning-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const limit = (over: Partial<CategoryLimit>): CategoryLimit => ({
  category: 'Mercado',
  status: 'NEW',
  limitCents: null,
  proposedCents: null,
  spentCents: 0,
  ...over,
})

const LIMITS: CategoryLimit[] = [
  limit({ category: 'Mercado', proposedCents: 80_000, spentCents: 30_000 }),
  limit({ category: 'Delivery', proposedCents: 20_000, spentCents: 10_000 }),
  limit({
    category: 'Lazer',
    status: 'ACTIVE',
    limitCents: 50_000,
    spentCents: 25_000,
  }),
  limit({
    category: 'Saúde',
    status: 'ACTIVE',
    limitCents: 40_000,
    spentCents: 44_000,
  }),
]

const DASHBOARD = {
  today: '2026-10-05',
  nextIncome: {
    recurrenceId: 'salary',
    description: 'Salário',
    date: '2026-10-30',
    amountCents: 500_000,
  },
  windowEnd: '2026-10-30',
  payables: [
    {
      kind: 'BILL',
      refId: 'card:2026-10-10',
      description: 'Fatura Nubank',
      dueDate: '2026-10-10',
      amountCents: 80_000,
    },
  ],
  availableCents: 123_400,
}

function stub(over: Partial<CategoryLimits> = {}) {
  return withFetch((path, _search, method) => {
    if (path === '/category-limits') {
      return jsonResponse(200, {
        month: '2026-10',
        limits: LIMITS,
        plannedIncomeCents: 500_000,
        debtInstallmentsCents: 100_000,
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
    }
    if (path === '/dashboard') return jsonResponse(200, DASHBOARD)
    if (
      path.startsWith('/category-limits/') &&
      (method === 'PUT' || method === 'DELETE')
    ) {
      return new Response(null, { status: 204 })
    }
    return jsonResponse(404, { message: 'not stubbed' })
  })
}

describe('PlanningScreen', () => {
  it('shows how far the emergency reserve is from the target', async () => {
    stub()
    await renderWithApi(<PlanningScreen />)
    const card = await screen.findByLabelText('Reserva de emergência')
    expect(within(card).getByText('R$ 10.000,00')).toBeOnTheScreen()
    expect(
      within(card).getByText('Alvo: R$ 16.000,00 (8 meses do essencial)'),
    ).toBeOnTheScreen()
    expect(within(card).getByText('Faltam R$ 6.000,00')).toBeOnTheScreen()
  })

  it('says the reserve is complete when nothing is missing', async () => {
    stub({
      reserve: {
        savedCents: 2_000_000,
        targetMonths: 6,
        targetCents: 1_200_000,
        missingCents: 0,
      },
    })
    await renderWithApi(<PlanningScreen />)
    const card = await screen.findByLabelText('Reserva de emergência')
    expect(within(card).getByText('Reserva completa')).toBeOnTheScreen()
  })

  it('explains the reserve without essential spending', async () => {
    stub({
      reserve: {
        savedCents: 0,
        targetMonths: 6,
        targetCents: null,
        missingCents: null,
      },
    })
    await renderWithApi(<PlanningScreen />)
    const card = await screen.findByLabelText('Reserva de emergência')
    expect(
      within(card).getByText('Sem gasto essencial nos últimos 6 meses'),
    ).toBeOnTheScreen()
  })

  it('shows the planned income, the budget and the free margin', async () => {
    stub()
    await renderWithApi(<PlanningScreen />)
    const summary = await screen.findByLabelText('Resumo do mês')
    expect(within(summary).getByText('R$ 5.000,00')).toBeOnTheScreen()
    // Active limits (500 + 400) + installments (1.000).
    expect(within(summary).getByText('R$ 1.900,00')).toBeOnTheScreen()
    expect(within(summary).getByText('R$ 3.100,00')).toBeOnTheScreen()
    expect(within(summary).getByText('Dia 5 de 31')).toBeOnTheScreen()
  })

  it('shows what is missing when the margin is negative', async () => {
    stub({ plannedIncomeCents: 100_000 })
    await renderWithApi(<PlanningScreen />)
    const summary = await screen.findByLabelText('Resumo do mês')
    expect(within(summary).getByText('Faltam R$ 900,00')).toBeOnTheScreen()
  })

  it('asks for the salary without planned income and hides the margin', async () => {
    stub({ plannedIncomeCents: null })
    await renderWithApi(<PlanningScreen />)
    const summary = await screen.findByLabelText('Resumo do mês')
    expect(
      within(summary).getByText('Cadastre o salário em Recorrentes'),
    ).toBeOnTheScreen()
    expect(within(summary).queryByText('Margem livre')).not.toBeOnTheScreen()
  })

  it('shows the pace warning and how much passed the limit', async () => {
    stub()
    await renderWithApi(<PlanningScreen />)
    const lazer = await screen.findByLabelText('Teto de Lazer')
    expect(within(lazer).getByText('Ritmo alto para o dia 5')).toBeOnTheScreen()
    const saude = screen.getByLabelText('Teto de Saúde')
    expect(within(saude).getByText('Passou R$ 40,00')).toBeOnTheScreen()
  })

  it('accepts a proposal with the proposed amount', async () => {
    const fetchStub = stub()
    await renderWithApi(<PlanningScreen />)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Aceitar Mercado' }),
    )
    await waitFor(() =>
      expect(fetchStub.calls).toContainEqual({
        path: '/category-limits/Mercado',
        body: { limitCents: 80_000 },
      }),
    )
  })

  it('declines a proposal', async () => {
    const fetchStub = stub()
    await renderWithApi(<PlanningScreen />)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Recusar Delivery' }),
    )
    await waitFor(() =>
      expect(fetchStub.calls.map((c) => c.path)).toContain(
        '/category-limits/Delivery',
      ),
    )
  })

  it('saves the amount typed in the sheet', async () => {
    const fetchStub = stub()
    await renderWithApi(<PlanningScreen />)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Ajustar Lazer' }),
    )
    const input = screen.getByLabelText('Teto (R$)')
    expect(input.props.value).toBe('500,00')
    await fireEvent.changeText(input, '612,50')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(fetchStub.calls).toContainEqual({
        path: '/category-limits/Lazer',
        body: { limitCents: 61_250 },
      }),
    )
  })

  it('lists the due items until the next income and what is left to spend', async () => {
    stub()
    await renderWithApi(<PlanningScreen />)
    const timeline = await screen.findByLabelText('Cronograma')
    expect(within(timeline).getByText('Fatura Nubank')).toBeOnTheScreen()
    expect(within(timeline).getByText('Salário')).toBeOnTheScreen()
    expect(screen.getByText('R$ 1.234,00')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Ver dívidas' }))
    expect(router.push).toHaveBeenCalledWith('/holdings')
  })
})
