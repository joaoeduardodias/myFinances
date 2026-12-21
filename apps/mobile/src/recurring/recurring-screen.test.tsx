import type { Recurrence } from '@myfinances/core/http/recurrences'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Alert } from 'react-native'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { RecurringScreen } from './recurring-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}))

afterEach(() => {
  restoreFetch()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

function make(overrides: Partial<Recurrence>): Recurrence {
  return {
    id: 'r',
    accountId: null,
    kind: 'MONTHLY',
    description: 'Aluguel',
    direction: 'OUT',
    expectedAmountCents: 100_000,
    dayRule: 'DAY_OF_MONTH',
    dayValue: 5,
    nonBusinessDayPolicy: 'KEEP',
    status: 'CONFIRMED',
    remainingInstallments: null,
    payrollDeduction: false,
    payrollSourceId: null,
    payrollSource: null,
    account: { name: 'Nubank', type: 'BANK' },
    paidOff: false,
    monthStatus: null,
    linkedCount: 0,
    lastLinkedDate: null,
    loan: null,
    ...overrides,
  }
}

const list: Recurrence[] = [
  make({
    id: 'rent',
    description: 'Aluguel',
    expectedAmountCents: 100_000,
    monthStatus: { state: 'PAID', date: '2026-12-05', days: 0 },
  }),
  make({
    id: 'loan',
    kind: 'LOAN',
    description: 'Financiamento',
    expectedAmountCents: 30_000,
    monthStatus: { state: 'DUE', date: '2026-12-25', days: 4 },
    loan: { remaining: 4, remainingCents: 120_000, endMonth: '2027-04' },
  }),
  make({
    id: 'salary',
    direction: 'IN',
    description: 'Salário',
    expectedAmountCents: 500_000,
    monthStatus: { state: 'PAID', date: '2026-12-05', days: 0 },
  }),
  make({
    id: 'va',
    kind: 'EXTERNAL',
    direction: 'IN',
    description: 'Vale alimentação',
    expectedAmountCents: 90_000,
    account: null,
  }),
  make({ id: 'sug', status: 'SUGGESTED', description: 'Academia' }),
  make({
    id: 'old',
    kind: 'LOAN',
    description: 'Carro',
    paidOff: true,
    status: 'PAID_OFF',
  }),
  make({ id: 'gone', status: 'DISMISSED', description: 'Streaming' }),
]

function serve(items: Recurrence[] = list) {
  return withFetch((path) => {
    if (path === '/recurrences')
      return jsonResponse(200, { recurrences: items })
    return jsonResponse(200, {})
  })
}

describe('RecurringScreen', () => {
  it('shows a loading indicator while the list loads', async () => {
    withFetch(() => new Promise<Response>(() => {}))
    await renderWithApi(<RecurringScreen />)
    expect(screen.getByLabelText('Carregando')).toBeOnTheScreen()
  })

  it('offers to retry when the request fails', async () => {
    const stub = withFetch(() => jsonResponse(500, { message: 'boom' }))
    await renderWithApi(<RecurringScreen />)

    expect(
      await screen.findByText('Não foi possível carregar os recorrentes.'),
    ).toBeOnTheScreen()
    stub.setHandler(() => jsonResponse(200, { recurrences: list }))
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    )

    expect(await screen.findByText('Financiamento')).toBeOnTheScreen()
  })

  it('shows the four indicators with the web numbers', async () => {
    serve()
    await renderWithApi(<RecurringScreen />)

    expect(await screen.findByText('Sai por mês')).toBeOnTheScreen()
    expect(screen.getByText('R$ 1.300,00')).toBeOnTheScreen()
    expect(screen.getByText('Entra por mês')).toBeOnTheScreen()
    expect(screen.getByText('R$ 5.900,00')).toBeOnTheScreen()
    expect(screen.getByText('R$ 900,00 fora da Pluggy')).toBeOnTheScreen()
    expect(screen.getByText('Pago este mês')).toBeOnTheScreen()
    expect(screen.getByText('2 de 3')).toBeOnTheScreen()
    expect(screen.getByText('ainda a pagar')).toBeOnTheScreen()
    expect(screen.getAllByText('R$ 1.200,00').length).toBeGreaterThan(0)
  })

  it('groups the active items with their totals and the rule and source line', async () => {
    serve()
    await renderWithApi(<RecurringScreen />)

    expect(await screen.findByText('Contas do mês')).toBeOnTheScreen()
    expect(screen.getByText('R$ 1.000,00/mês · 1 de 1 pagos')).toBeOnTheScreen()
    expect(screen.getAllByText('Todo dia 5 · Nubank').length).toBeGreaterThan(0)
    expect(screen.getByText('Recebimentos')).toBeOnTheScreen()
    expect(screen.getByText('R$ 900,00/mês · lançados à mão')).toBeOnTheScreen()
    expect(screen.getByText('pago 05/12')).toBeOnTheScreen()
    expect(
      screen.getByText('faltam 4 parcelas · R$ 1.200,00 · até abr/27'),
    ).toBeOnTheScreen()
  })

  it('opens an item and the new recurrence form', async () => {
    serve()
    await renderWithApi(<RecurringScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: /Aluguel/ }),
    )
    expect(router.push).toHaveBeenCalledWith('/recurrence/rent')

    await fireEvent.press(
      screen.getByRole('button', { name: 'Novo recorrente' }),
    )
    expect(router.push).toHaveBeenCalledWith('/recurrence-form')
  })

  it('confirms a suggestion with the same request as the web', async () => {
    const stub = serve()
    await renderWithApi(<RecurringScreen />)

    expect(await screen.findByText(/1 sugestão/)).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Confirmar Academia' }),
    )

    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/recurrences/sug',
        body: { status: 'CONFIRMED' },
      }),
    )
  })

  it('asks before dismissing a suggestion and only then dismisses it', async () => {
    const stub = serve()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<RecurringScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Descartar Academia' }),
    )
    expect(alert).toHaveBeenCalledTimes(1)
    expect(stub.calls.map((c) => c.path)).not.toContain(
      '/recurrences/sug/dismiss',
    )

    const buttons = alert.mock.calls[0]?.[2]
    buttons?.find((b) => b.text === 'Descartar')?.onPress?.()

    await waitFor(() =>
      expect(stub.calls.map((c) => c.path)).toContain(
        '/recurrences/sug/dismiss',
      ),
    )
  })

  it('does not dismiss when the confirmation is cancelled', async () => {
    const stub = serve()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<RecurringScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Descartar Academia' }),
    )
    alert.mock.calls[0]?.[2]?.find((b) => b.text === 'Cancelar')?.onPress?.()

    expect(stub.calls.map((c) => c.path)).not.toContain(
      '/recurrences/sug/dismiss',
    )
  })

  it('filters by the paid off and dismissed tabs with their counts', async () => {
    serve()
    await renderWithApi(<RecurringScreen />)

    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Quitados (1)' }),
    )
    expect(screen.getByText('Carro')).toBeOnTheScreen()
    expect(screen.queryByText('Financiamento')).not.toBeOnTheScreen()

    await fireEvent.press(
      screen.getByRole('radio', { name: 'Descartados (1)' }),
    )
    expect(screen.getByText('Streaming')).toBeOnTheScreen()
    expect(screen.queryByText('Carro')).not.toBeOnTheScreen()
  })

  it('searches the active items by text', async () => {
    serve()
    await renderWithApi(<RecurringScreen />)

    await fireEvent.changeText(
      await screen.findByLabelText('Buscar recorrente'),
      'finan',
    )
    expect(screen.getByText('Financiamento')).toBeOnTheScreen()
    expect(screen.queryByText('Aluguel')).not.toBeOnTheScreen()

    await fireEvent.changeText(
      screen.getByLabelText('Buscar recorrente'),
      'zzz',
    )
    expect(screen.getByText('Nenhum recorrente encontrado.')).toBeOnTheScreen()
  })

  it('reopens a paid off loan and reactivates a dismissed one', async () => {
    const stub = serve()
    await renderWithApi(<RecurringScreen />)

    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Quitados (1)' }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Reabrir Carro' }))
    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/recurrences/old',
        body: { status: 'CONFIRMED' },
      }),
    )

    await fireEvent.press(
      screen.getByRole('radio', { name: 'Descartados (1)' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Reativar Streaming' }),
    )
    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/recurrences/gone',
        body: { status: 'CONFIRMED' },
      }),
    )
  })

  it('shows empty states', async () => {
    serve([])
    await renderWithApi(<RecurringScreen />)

    expect(
      await screen.findByText('Nenhum recorrente ativo.'),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Quitados (0)' }))
    expect(screen.getByText('Nenhum empréstimo quitado.')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('radio', { name: 'Descartados (0)' }),
    )
    expect(screen.getByText('Nenhum recorrente descartado.')).toBeOnTheScreen()
    expect(screen.queryByText(/sugest/)).not.toBeOnTheScreen()
  })
})
