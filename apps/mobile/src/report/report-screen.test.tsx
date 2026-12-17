import type { Analysis } from '@myfinances/core/http/analysis'
import type { MonthReport } from '@myfinances/core/http/reports'
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { ScrollView } from 'react-native'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { ReportScreen } from './report-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const months = Array.from({ length: 12 }, (_, i) => ({
  month: `${i < 2 ? 2025 : 2026}-${String(((i + 10) % 12) + 1).padStart(2, '0')}`,
  incomeCents: 100_000,
  essentialCents: 40_000,
  avoidableCents: 10_000,
  emergencyCents: 0,
  debtCents: 0,
  unclassifiedCents: 0,
  investedCents: 0,
}))

const ANALYSIS: Analysis = {
  from: '2025-11-01',
  to: '2026-10-27',
  month: null,
  months,
  totals: {
    incomeCents: 1_300_000,
    essentialCents: 600_000,
    avoidableCents: 200_000,
    emergencyCents: 0,
    debtCents: 100_000,
    unclassifiedCents: 100_000,
    investedCents: 0,
  },
  categories: [
    {
      category: 'Mercado',
      group: 'essential',
      totalCents: 500_000,
      averageCents: 41_667,
      count: 30,
    },
    {
      category: 'Lazer',
      group: 'avoidable',
      totalCents: 200_000,
      averageCents: 16_667,
      count: 5,
    },
  ],
  topExpenses: [
    {
      id: 't9',
      date: '2026-10-02',
      description: 'Aluguel',
      amountCents: -180_000,
      category: 'Moradia',
      necessity: null,
      accountName: 'Conta',
      group: 'essential',
    },
  ],
  topAvoidable: [],
  uncategorized: { count: 0, totalCents: 0 },
}

const REPORT: MonthReport = {
  month: '2026-10',
  previousMonth: '2026-09',
  partial: true,
  score: {
    total: 72,
    parts: [
      {
        key: 'SURPLUS',
        points: 12.5,
        ratio: 0.1,
        missing: null,
        asOfToday: false,
      },
      { key: 'DEBTS', points: 25, ratio: 0.1, missing: null, asOfToday: true },
      {
        key: 'LIMITS',
        points: null,
        ratio: null,
        missing: 'NO_LIMITS',
        asOfToday: false,
      },
      {
        key: 'RESERVE',
        points: 16.5,
        ratio: 4,
        missing: null,
        asOfToday: true,
      },
    ],
  },
  split: {
    incomeCents: 1_000_000,
    needsCents: 500_000,
    wantsCents: 200_000,
    futureCents: 250_000,
    unclassifiedCents: 50_000,
  },
  categories: [
    {
      category: 'Mercado',
      group: 'essential',
      totalCents: 112_000,
      previousCents: 100_000,
    },
  ],
  reserveTargetMonths: 12,
}

function stub() {
  return withFetch((path, search, method) => {
    const params = new URLSearchParams(search)
    if (path === '/reports/month') {
      const month = params.get('month')
      return jsonResponse(
        200,
        month && month !== REPORT.month
          ? { ...REPORT, month, partial: false }
          : REPORT,
      )
    }
    if (path === '/analysis') return jsonResponse(200, ANALYSIS)
    if (path === '/advisor')
      return jsonResponse(200, { summary: null, goals: [] })
    if (path === '/analysis/transactions') {
      return jsonResponse(200, {
        transactions: [
          {
            id: 't1',
            date: '2026-10-20',
            description: 'Supermercado Dia',
            amountCents: -15_000,
            category: 'Mercado',
            necessity: null,
            accountName: 'Conta Itaú',
            group: 'essential',
            categoryLocked: false,
          },
        ],
      })
    }
    if (path === '/category-necessities') {
      return jsonResponse(200, {
        categories: [
          { category: 'Mercado', necessity: 'ESSENTIAL', isDefault: true },
        ],
      })
    }
    if (path.startsWith('/category-necessities/') && method === 'PUT') {
      return new Response(null, { status: 204 })
    }
    return jsonResponse(404, { message: 'not stubbed' })
  })
}

describe('ReportScreen', () => {
  it('shows the health score with its parts', async () => {
    stub()
    await renderWithApi(<ReportScreen />)
    const card = await screen.findByLabelText('Nota de saúde')
    expect(within(card).getByText('72')).toBeOnTheScreen()
    expect(within(card).getByText('Atenção')).toBeOnTheScreen()
    expect(within(card).getByText('12,5 de 25')).toBeOnTheScreen()
    expect(within(card).getByText('Sem tetos ativos')).toBeOnTheScreen()
    expect(within(card).getAllByText('hoje')).toHaveLength(2)
  })

  it('measures the reserve against the target from the profile', async () => {
    stub()
    await renderWithApi(<ReportScreen />)
    const card = await screen.findByLabelText('Nota de saúde')
    expect(
      within(card).getByText('12 meses do essencial guardados'),
    ).toBeOnTheScreen()
  })

  it('marks the current month as partial', async () => {
    stub()
    await renderWithApi(<ReportScreen />)
    expect(await screen.findByText('Parcial')).toBeOnTheScreen()
    expect(screen.getByText('O mês ainda não fechou')).toBeOnTheScreen()
  })

  it('moves to the previous month with the arrow', async () => {
    const fetchStub = stub()
    await renderWithApi(<ReportScreen />)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Mês anterior' }),
    )
    expect(await screen.findByText('setembro de 2026')).toBeOnTheScreen()
    expect(screen.queryByText('Parcial')).not.toBeOnTheScreen()
    expect(
      fetchStub.calls.filter((c) => c.path === '/reports/month'),
    ).toHaveLength(2)
  })

  it('keeps the month arrows while the analysis of the new month loads', async () => {
    const fetchStub = stub()
    await renderWithApi(<ReportScreen />)
    const previous = await screen.findByRole('button', { name: 'Mês anterior' })
    fetchStub.setHandler((path, search) => {
      if (path === '/analysis' && search.includes('month=')) {
        return new Promise<Response>(() => {})
      }
      return jsonResponse(
        200,
        path === '/reports/month'
          ? { ...REPORT, month: '2026-09', partial: false }
          : { summary: null, goals: [] },
      )
    })
    await fireEvent.press(previous)
    expect(await screen.findByText('setembro de 2026')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Próximo mês' }),
    ).toBeOnTheScreen()
  })

  it('shows the split, the top categories and the biggest expenses', async () => {
    stub()
    await renderWithApi(<ReportScreen />)
    const split = await screen.findByLabelText('50/30/20')
    expect(
      within(split).getByText('Sem classificação: R$ 500,00'),
    ).toBeOnTheScreen()
    const top = screen.getByLabelText('Principais categorias')
    expect(within(top).getByText('+12% vs set')).toBeOnTheScreen()
    expect(await screen.findByText('Aluguel')).toBeOnTheScreen()
  })

  it('scrolls down to every category with "Ver todas"', async () => {
    stub()
    await renderWithApi(<ReportScreen />)
    const allCategories = await screen.findByLabelText('Para onde foi')
    await fireEvent(allCategories, 'layout', {
      nativeEvent: { layout: { x: 0, y: 840, width: 360, height: 400 } },
    })
    await fireEvent.press(screen.getByRole('button', { name: 'Ver todas' }))
    expect(ScrollView.prototype.scrollTo).toHaveBeenCalledWith({
      y: 840,
      animated: true,
    })
  })

  it('opens the transactions of a category', async () => {
    stub()
    await renderWithApi(<ReportScreen />)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Categoria Lazer' }),
    )
    expect(await screen.findByText('Supermercado Dia')).toBeOnTheScreen()
  })

  it('switches a category to avoidable and reloads the analysis', async () => {
    const fetchStub = stub()
    await renderWithApi(<ReportScreen />)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Essencial ou evitável' }),
    )
    const group = await screen.findByLabelText('Padrão de Mercado')
    const analysisCalls = () =>
      fetchStub.calls.filter((c) => c.path === '/analysis').length
    const before = analysisCalls()
    await fireEvent.press(
      within(group).getByRole('radio', { name: 'Evitável' }),
    )
    await waitFor(() =>
      expect(fetchStub.calls).toContainEqual({
        path: '/category-necessities/Mercado',
        body: { necessity: 'AVOIDABLE' },
      }),
    )
    await waitFor(() => expect(analysisCalls()).toBeGreaterThan(before))
  })
})
