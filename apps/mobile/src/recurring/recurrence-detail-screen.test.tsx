import type {
  LinkCandidate,
  Recurrence,
  RecurrenceDetail,
  RecurrenceTx,
} from '@myfinances/core/http/recurrences'
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router } from 'expo-router'
import { Alert } from 'react-native'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { RecurrenceDetailScreen } from './recurrence-detail-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'rent' }),
}))

afterEach(() => {
  restoreFetch()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

function make(overrides: Partial<Recurrence> = {}): Recurrence {
  return {
    id: 'rent',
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
    monthStatus: { state: 'PAID', date: '2026-12-05', days: 0 },
    linkedCount: 2,
    lastLinkedDate: '2026-12-05',
    loan: null,
    ...overrides,
  }
}

function tx(id: string, description: string, date: string): RecurrenceTx {
  return {
    id,
    date,
    description,
    amountCents: 100_000,
    account: { name: 'Nubank' },
  }
}

function detail(overrides: Partial<RecurrenceDetail> = {}): RecurrenceDetail {
  return {
    recurrence: make(),
    months: [
      { month: '2026-10', amountCents: 100_000 },
      { month: '2026-11', amountCents: 100_000 },
      { month: '2026-12', amountCents: 0 },
    ],
    linked: {
      total: 2,
      items: [
        tx('t1', 'PIX ALUGUEL', '2026-12-05'),
        tx('t2', 'PIX ALUGUEL NOV', '2026-11-05'),
      ],
    },
    suggestions: [],
    ...overrides,
  }
}

function candidate(
  id: string,
  description: string,
  overrides: Partial<LinkCandidate> = {},
): LinkCandidate {
  return {
    ...tx(id, description, '2026-10-05'),
    linkedTo: null,
    linkedHere: false,
    ...overrides,
  }
}

function serve(data: RecurrenceDetail = detail()) {
  return withFetch((path, search, method) => {
    if (path === '/recurrences/rent' && method === 'GET')
      return jsonResponse(200, data)
    if (path === '/recurrences/rent/link-candidates') {
      if (search.includes('linked=true'))
        return jsonResponse(200, {
          total: 1,
          page: 1,
          pageSize: 10,
          items: [candidate('t1', 'PIX ALUGUEL', { linkedHere: true })],
        })
      if (search.includes('page=2'))
        return jsonResponse(200, {
          total: 12,
          page: 2,
          pageSize: 10,
          items: [candidate('c11', 'Aluguel de setembro')],
        })
      return jsonResponse(200, {
        total: 12,
        page: 1,
        pageSize: 10,
        items: [
          candidate('c1', 'Aluguel de outubro'),
          candidate('c2', 'Aluguel de agosto', {
            linkedTo: { id: 'other', description: 'Condomínio' },
          }),
        ],
      })
    }
    if (path === '/recurrences/rent/links')
      return jsonResponse(200, { linked: 2, similar: 1 })
    return jsonResponse(200, {})
  })
}

describe('RecurrenceDetailScreen', () => {
  it('shows a loading indicator while the detail loads', async () => {
    withFetch(() => new Promise<Response>(() => {}))
    await renderWithApi(<RecurrenceDetailScreen />)
    expect(screen.getByLabelText('Carregando')).toBeOnTheScreen()
  })

  it('offers to retry when the detail fails', async () => {
    const stub = withFetch(() => jsonResponse(500, { message: 'boom' }))
    await renderWithApi(<RecurrenceDetailScreen />)

    expect(
      await screen.findByText('Não foi possível carregar o detalhe.'),
    ).toBeOnTheScreen()
    stub.setHandler(() => jsonResponse(200, detail()))
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    )

    expect(
      await screen.findByText('Transações vinculadas (2)'),
    ).toBeOnTheScreen()
  })

  it('shows the header, the months and the linked transactions', async () => {
    serve()
    await renderWithApi(<RecurrenceDetailScreen />)

    expect(await screen.findByText('Todo dia 5 · Nubank')).toBeOnTheScreen()
    expect(screen.getByText('pago 05/12')).toBeOnTheScreen()
    expect(
      screen.getByLabelText(
        'Últimos 6 meses: out/26 R$ 1.000,00, nov/26 R$ 1.000,00, dez/26 R$ 0,00',
      ),
    ).toBeOnTheScreen()
    expect(screen.getByText('Transações vinculadas (2)')).toBeOnTheScreen()
    expect(
      screen.getByText('05/12/2026 · PIX ALUGUEL · Nubank'),
    ).toBeOnTheScreen()
  })

  it('explains an empty linked list', async () => {
    serve(detail({ linked: { total: 0, items: [] } }))
    await renderWithApi(<RecurrenceDetailScreen />)

    expect(
      await screen.findByText(
        'Nenhuma ainda. Escolha as transações que são deste recorrente.',
      ),
    ).toBeOnTheScreen()
  })

  it('shows only the note for a recurrence outside Pluggy', async () => {
    serve(detail({ recurrence: make({ kind: 'EXTERNAL', account: null }) }))
    await renderWithApi(<RecurrenceDetailScreen />)

    expect(
      await screen.findByText(
        'Lançado à mão: não passa pela Pluggy, conta como feito na data e fica fora do "Quanto posso gastar".',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByText(/Transações vinculadas/)).not.toBeOnTheScreen()
    expect(
      screen.queryByRole('button', { name: 'Escolher transações' }),
    ).not.toBeOnTheScreen()
  })

  it('unlinks a transaction directly, like the web', async () => {
    const stub = serve()
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Desvincular PIX ALUGUEL de 05/12/2026',
      }),
    )

    await waitFor(() =>
      expect(stub.calls.map((c) => c.path)).toContain(
        '/recurrences/rent/links/t1',
      ),
    )
  })

  it('links or refuses a suggested transaction', async () => {
    const stub = serve(
      detail({ suggestions: [tx('s1', 'PIX ALUGUEL JAN', '2026-12-30')] }),
    )
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<RecurrenceDetailScreen />)

    expect(
      await screen.findByText(/Parece deste recorrente:/),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Vincular' }))
    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/recurrences/rent/links',
        body: { transactionIds: ['s1'] },
      }),
    )
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Recorrentes',
        '3 transações vinculadas (1 parecida).',
      ),
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Não é' }))
    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/recurrences/rent/link-dismissals',
        body: { transactionId: 's1' },
      }),
    )
  })

  it('lists the link candidates, pages and links several at once', async () => {
    const stub = serve()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Escolher transações' }),
    )
    expect(await screen.findByText('Aluguel de outubro')).toBeOnTheScreen()
    expect(screen.getByText('Página 1 de 2')).toBeOnTheScreen()
    expect(screen.getByText(/de: Condomínio/)).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Salvar vínculos' }),
    ).toBeDisabled()

    await fireEvent.press(
      screen.getByRole('checkbox', { name: /Aluguel de outubro/ }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Próxima' }))
    expect(await screen.findByText('Aluguel de setembro')).toBeOnTheScreen()
    expect(screen.getByText('Página 2 de 2')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('checkbox', { name: /Aluguel de setembro/ }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Salvar vínculos' }),
    )

    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/recurrences/rent/links',
        body: { transactionIds: ['c1', 'c11'] },
      }),
    )
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Recorrentes',
        '3 transações vinculadas (1 parecida).',
      ),
    )
  })

  it('searches the candidates by description', async () => {
    const stub = serve()
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Escolher transações' }),
    )
    await screen.findByText('Aluguel de outubro')
    stub.setHandler((path, search) => {
      if (path === '/recurrences/rent') return jsonResponse(200, detail())
      return jsonResponse(200, {
        total: search.includes('search=cond') ? 0 : 1,
        page: 1,
        pageSize: 10,
        items: [],
      })
    })
    await fireEvent.changeText(
      screen.getByLabelText('Buscar transação'),
      'cond',
    )

    expect(
      await screen.findByText('Nenhuma transação encontrada.'),
    ).toBeOnTheScreen()
  })

  it('unlinks from the all-linked sheet and links the added ones', async () => {
    const stub = serve(
      detail({
        linked: { total: 5, items: [tx('t1', 'PIX ALUGUEL', '2026-12-05')] },
      }),
    )
    jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Ver todas (5)' }),
    )
    expect(
      await screen.findByText('Desmarque para desvincular.'),
    ).toBeOnTheScreen()
    expect(screen.queryByLabelText('Buscar transação')).not.toBeOnTheScreen()
    await fireEvent.press(
      await screen.findByRole('checkbox', { name: /PIX ALUGUEL/ }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Salvar vínculos' }),
    )

    await waitFor(() =>
      expect(stub.calls.map((c) => c.path)).toContain(
        '/recurrences/rent/links/t1',
      ),
    )
    expect(stub.calls.map((c) => c.path)).not.toContain(
      '/recurrences/rent/links',
    )
  })

  it('opens the form to edit', async () => {
    serve()
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Editar Aluguel' }),
    )

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/recurrence-form',
      params: { id: 'rent' },
    })
  })

  it('dismisses without confirmation, like the web, and goes back', async () => {
    const stub = serve()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Descartar' }),
    )

    await waitFor(() => expect(router.back).toHaveBeenCalled())
    expect(stub.calls.map((c) => c.path)).toContain('/recurrences/rent/dismiss')
    expect(alert).not.toHaveBeenCalled()
  })

  it('deletes only after confirming and goes back', async () => {
    const stub = serve()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Apagar' }))

    // Only the detail GET so far: no DELETE before the confirmation.
    expect(
      stub.calls.filter((c) => c.path === '/recurrences/rent'),
    ).toHaveLength(1)
    expect(alert).toHaveBeenCalledWith(
      'Apagar recorrente?',
      '"Aluguel" será apagado. As transações continuam, só perdem o vínculo. Se a Pluggy continuar trazendo, ele pode voltar como sugestão; para não voltar, use Descartar.',
      expect.any(Array),
    )
    const buttons = alert.mock.calls[0]?.[2] ?? []
    expect(buttons.map((b) => b.text)).toEqual(['Cancelar', 'Apagar'])
    buttons.find((b) => b.text === 'Apagar')?.onPress?.()

    await waitFor(() => expect(router.back).toHaveBeenCalled())
    // One GET (initial load) + one DELETE: the deleted recurrence is never
    // refetched (it would 404 and flash an error).
    expect(
      stub.calls.filter((c) => c.path === '/recurrences/rent'),
    ).toHaveLength(2)
    expect(
      screen.queryByText('Não foi possível carregar o detalhe.'),
    ).not.toBeOnTheScreen()
  })

  it('does not delete when the confirmation is cancelled', async () => {
    const stub = serve()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Apagar' }))
    alert.mock.calls[0]?.[2]?.find((b) => b.text === 'Cancelar')?.onPress?.()

    expect(router.back).not.toHaveBeenCalled()
    expect(
      stub.calls.filter((c) => c.path === '/recurrences/rent'),
    ).toHaveLength(1)
  })

  it('marks a loan as paid off', async () => {
    const stub = serve(
      detail({
        recurrence: make({
          kind: 'LOAN',
          loan: { remaining: 2, remainingCents: 200_000, endMonth: '2027-02' },
        }),
      }),
    )
    await renderWithApi(<RecurrenceDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Marcar como quitado' }),
    )

    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/recurrences/rent',
        body: { status: 'PAID_OFF' },
      }),
    )
  })

  it('keeps the mark as paid off hidden for a monthly bill', async () => {
    serve()
    await renderWithApi(<RecurrenceDetailScreen />)
    await screen.findByText('Transações vinculadas (2)')
    expect(
      screen.queryByRole('button', { name: 'Marcar como quitado' }),
    ).not.toBeOnTheScreen()
    expect(
      within(screen.getByLabelText('Transações vinculadas')).getAllByText(/PIX/)
        .length,
    ).toBe(2)
  })
})
