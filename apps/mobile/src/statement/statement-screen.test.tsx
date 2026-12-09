import { formatBRL, todayInSaoPaulo } from '@myfinances/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, fireEvent, waitFor, within } from '@testing-library/react-native'
import { router } from 'expo-router'
import { screen } from 'expo-router/testing-library'
import * as Sharing from 'expo-sharing'
import { REFRESH_TOKEN_KEY } from '@/auth/session'
import {
  createMemoryStore,
  jsonResponse,
  renderTabsApp,
  restoreFetch,
  withFetch,
} from '@/test-utils/auth-app'

const mockWrite = jest.fn()
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache-dir' },
  File: jest.fn().mockImplementation((_dir: string, name: string) => ({
    uri: `file:///cache/${name}`,
    write: (...args: unknown[]) => mockWrite(...args),
  })),
}))
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}))

beforeEach(async () => {
  await AsyncStorage.clear()
  jest.clearAllMocks()
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true)
})
afterEach(restoreFetch)

const today = todayInSaoPaulo()
const yesterday = new Date(`${today}T12:00:00Z`)
yesterday.setUTCDate(yesterday.getUTCDate() - 1)
const yesterdayIso = yesterday.toISOString().slice(0, 10)

const dashboard = {
  today,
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
          { id: 'a1', name: 'Conta corrente', number: null, balanceCents: 1 },
          { id: 'a2', name: 'Caixinha', number: null, balanceCents: 2 },
        ],
      },
    ],
  },
  cards: {
    totalCents: 0,
    limitCents: null,
    limitUsedCents: 0,
    items: [
      {
        id: 'k1',
        name: 'Cartão Caixa',
        number: '0187',
        balanceCents: 0,
        creditLimitCents: 1000,
      },
    ],
  },
}

function transaction(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    accountId: 'a1',
    date: today,
    description: `Compra ${id}`,
    amountCents: -1000,
    category: 'Mercado',
    isTransfer: false,
    source: 'PLUGGY',
    account: { name: 'Conta corrente', type: 'BANK' },
    transferAccount: null,
    necessity: null,
    recurrenceId: null,
    installmentNumber: null,
    totalInstallments: null,
    descriptionLocked: false,
    categoryLocked: false,
    ...overrides,
  }
}

function pageOf(
  page: number,
  totalPages: number,
  transactions: unknown[],
  extra: Record<string, unknown> = {},
) {
  return {
    transactions,
    page,
    totalPages,
    total: 5,
    totals: { incomeCents: 200000, expenseCents: -50000, netCents: 150000 },
    days: [
      { date: today, netCents: -2500 },
      { date: yesterdayIso, netCents: 10000 },
    ],
    ...extra,
  }
}

interface Answers {
  review?: () => Response
  transactions?: (search: URLSearchParams) => Response
  export?: () => Response
}

function handle(answers: Answers = {}) {
  return (path: string, search: string) => {
    if (path.endsWith('/mobile/sessions/refresh')) {
      return jsonResponse(201, { token: 'access', refreshToken: 'refresh-2' })
    }
    if (path.endsWith('/dashboard')) return jsonResponse(200, dashboard)
    if (path.endsWith('/connections')) {
      return jsonResponse(200, { connections: [] })
    }
    if (path.endsWith('/categories')) {
      return jsonResponse(200, { categories: ['Mercado', 'Lazer'] })
    }
    if (path.endsWith('/transactions/review')) {
      const empty = { total: 0, items: [] }
      return (
        answers.review?.() ??
        jsonResponse(200, {
          recurrences: empty,
          transfers: empty,
          uncategorized: empty,
        })
      )
    }
    if (path.endsWith('/transactions/export')) {
      return (
        answers.export?.() ??
        new Response('a;b', {
          status: 200,
          headers: {
            'content-disposition': 'attachment; filename="extrato.csv"',
          },
        })
      )
    }
    if (path.endsWith('/transactions')) {
      const params = new URLSearchParams(search)
      return (
        answers.transactions?.(params) ??
        jsonResponse(200, pageOf(1, 1, [transaction('t1')]))
      )
    }
    return jsonResponse(404, { message: 'not found' })
  }
}

async function renderStatement(answers: Answers = {}, url = '/statement') {
  const stub = withFetch(handle(answers))
  const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
  const app = await renderTabsApp(store, url)
  return { stub, app }
}

function transactionSearches(stub: { calls: { path: string }[] }) {
  return stub.calls.filter((call) => call.path.endsWith('/transactions'))
}

describe('Statement tab', () => {
  it('groups transactions by day with the day net', async () => {
    await renderStatement({
      transactions: () =>
        jsonResponse(
          200,
          pageOf(1, 1, [
            transaction('t1'),
            transaction('t2'),
            transaction('t3', { date: yesterdayIso }),
          ]),
        ),
    })

    const todayHeader = await screen.findByLabelText('Hoje')
    expect(
      await within(todayHeader).findByText(formatBRL(-2500)),
    ).toBeOnTheScreen()
    const yesterdayHeader = screen.getByLabelText('Ontem')
    expect(
      within(yesterdayHeader).getByText(formatBRL(10000)),
    ).toBeOnTheScreen()
    for (const name of ['Compra t1', 'Compra t2', 'Compra t3']) {
      expect(screen.getByText(name)).toBeOnTheScreen()
    }
  })

  it('loads the next page at the end of the list', async () => {
    const { stub } = await renderStatement({
      transactions: (search) =>
        search.get('page') === '2'
          ? jsonResponse(200, pageOf(2, 2, [transaction('t2')]))
          : jsonResponse(200, pageOf(1, 2, [transaction('t1')])),
    })
    await screen.findByText('Compra t1')

    await fireEvent(screen.getByTestId('statement-list'), 'endReached')

    expect(await screen.findByText('Compra t2')).toBeOnTheScreen()
    expect(screen.getByText('Compra t1')).toBeOnTheScreen()
    expect(transactionSearches(stub).length).toBe(2)
  })

  it('changing a filter on page 3 restarts at page 1 without mixing items', async () => {
    const requested: string[] = []
    await renderStatement({
      transactions: (search) => {
        requested.push(`${search.get('page')}:${search.getAll('accountId')}`)
        const page = Number(search.get('page'))
        const filtered = search.getAll('accountId').length > 0
        return jsonResponse(
          200,
          pageOf(page, 3, [transaction(`${filtered ? 'f' : 'p'}${page}`)]),
        )
      },
    })
    await screen.findByText('Compra p1')
    await fireEvent(screen.getByTestId('statement-list'), 'endReached')
    await screen.findByText('Compra p2')
    await fireEvent(screen.getByTestId('statement-list'), 'endReached')
    await screen.findByText('Compra p3')

    await fireEvent.press(await screen.findByRole('button', { name: /Nubank/ }))

    expect(await screen.findByText('Compra f1')).toBeOnTheScreen()
    expect(screen.queryByText('Compra p1')).not.toBeOnTheScreen()
    expect(screen.queryByText('Compra p3')).not.toBeOnTheScreen()
    expect(requested.at(-1)).toBe('1:a1,a2')
  })

  it('search sends q', async () => {
    const queries: (string | null)[] = []
    await renderStatement({
      transactions: (search) => {
        queries.push(search.get('q'))
        return jsonResponse(200, pageOf(1, 1, [transaction('t1')]))
      },
    })
    await screen.findByText('Compra t1')

    await fireEvent.changeText(screen.getByLabelText('Buscar'), 'mercado')

    await waitFor(() => expect(queries.at(-1)).toBe('mercado'))
  })

  it('bank chip filters by its accounts', async () => {
    const { stub } = await renderStatement()
    await screen.findByText('Compra t1')

    const chip = await screen.findByRole('button', { name: /Nubank/ })
    await fireEvent.press(chip)

    await waitFor(() => {
      const last = transactionSearches(stub).length
      expect(last).toBeGreaterThan(1)
    })
    expect(
      screen.getByRole('button', { name: /Nubank/, selected: true }),
    ).toBeOnTheScreen()
  })

  it('opens filtered by the accounts received from Home', async () => {
    const accounts: string[][] = []
    await renderStatement(
      {
        transactions: (search) => {
          accounts.push(search.getAll('accountId'))
          return jsonResponse(200, pageOf(1, 1, [transaction('t1')]))
        },
      },
      '/statement?accountId=a1,a2',
    )
    await screen.findByText('Compra t1')

    expect(accounts[0]).toEqual(['a1', 'a2'])
  })

  it('shows totals of the filter', async () => {
    await renderStatement()
    await screen.findByText('Compra t1')

    const summary = screen.getByLabelText('Resumo do período')
    expect(within(summary).getByText('Líquido no filtro')).toBeOnTheScreen()
    expect(within(summary).getByText(formatBRL(200000))).toBeOnTheScreen()
    expect(within(summary).getByText(formatBRL(-50000))).toBeOnTheScreen()
    expect(within(summary).getByText(formatBRL(150000))).toBeOnTheScreen()
  })

  it('eye hides amounts', async () => {
    await renderStatement()
    await screen.findByText('Compra t1')
    await screen.findByRole('button', { name: /Nubank, R\$ 1\.500,50/ })
    expect(screen.getAllByText(formatBRL(-1000)).length).toBeGreaterThan(0)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )

    await waitFor(() =>
      expect(screen.queryByText(formatBRL(-1000))).not.toBeOnTheScreen(),
    )
    expect(screen.getAllByText('R$ •••••').length).toBeGreaterThan(0)
    expect(screen.queryByText(/R\$\s*\d/)).not.toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Nubank, R$ •••••' }),
    ).toBeOnTheScreen()
    expect(screen.getByText('Compra t1')).toBeOnTheScreen()
  })

  it('pull to refresh refetches', async () => {
    const { stub } = await renderStatement()
    await screen.findByText('Compra t1')
    const before = transactionSearches(stub).length

    const { refreshControl } = screen.getByTestId('statement-list').props
    await act(async () => {
      await refreshControl.props.onRefresh()
    })

    expect(transactionSearches(stub).length).toBeGreaterThan(before)
  })

  it('export writes the file and opens the share sheet', async () => {
    await renderStatement()
    await screen.findByText('Compra t1')

    await fireEvent.press(screen.getByRole('button', { name: 'Exportar' }))

    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith(
        'file:///cache/extrato.csv',
        { mimeType: 'text/csv', dialogTitle: 'Exportar extrato' },
      ),
    )
    expect(mockWrite).toHaveBeenCalled()
  })

  it('export shows the API message on 400', async () => {
    await renderStatement({
      export: () =>
        jsonResponse(400, { message: 'Período grande demais para exportar.' }),
    })
    await screen.findByText('Compra t1')

    await fireEvent.press(screen.getByRole('button', { name: 'Exportar' }))

    expect(
      await screen.findByText('Período grande demais para exportar.'),
    ).toBeOnTheScreen()
    expect(Sharing.shareAsync).not.toHaveBeenCalled()
  })

  it('category chosen in the filter sheet is sent to the API', async () => {
    const categories: (string | null)[] = []
    await renderStatement({
      transactions: (search) => {
        categories.push(search.get('category'))
        return jsonResponse(200, pageOf(1, 1, [transaction('t1')]))
      },
    })
    await screen.findByText('Compra t1')

    await fireEvent.press(screen.getByRole('button', { name: 'Filtros' }))
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Categoria: Lazer' }),
    )

    await waitFor(() => expect(categories.at(-1)).toBe('Lazer'))
  })

  it('previous month button requests the previous month', async () => {
    const froms: (string | null)[] = []
    await renderStatement({
      transactions: (search) => {
        froms.push(search.get('from'))
        return jsonResponse(200, pageOf(1, 1, [transaction('t1')]))
      },
    })
    await screen.findByText('Compra t1')

    await fireEvent.press(screen.getByRole('button', { name: 'Mês anterior' }))

    await waitFor(() => expect(froms.at(-1)).not.toBe(froms[0]))
  })

  it('keeps trailing spaces while typing in the search box', async () => {
    const queries: (string | null)[] = []
    await renderStatement({
      transactions: (search) => {
        queries.push(search.get('q'))
        return jsonResponse(200, pageOf(1, 1, [transaction('t1')]))
      },
    })
    await screen.findByText('Compra t1')
    const input = screen.getByLabelText('Buscar')

    await fireEvent.changeText(input, 'pão ')
    await waitFor(() => expect(queries.at(-1)).toBe('pão'))

    expect(screen.getByLabelText('Buscar').props.value).toBe('pão ')
  })

  it('export shows a Portuguese message on a network failure', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderStatement({
      export: () => {
        throw new TypeError('Network request failed')
      },
    })
    await screen.findByText('Compra t1')

    await fireEvent.press(screen.getByRole('button', { name: 'Exportar' }))

    expect(
      await screen.findByText(
        'Não foi possível exportar o extrato. Tente novamente.',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Network request failed')).not.toBeOnTheScreen()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('export shows a Portuguese message when writing the file fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    mockWrite.mockRejectedValueOnce(new Error('ENOSPC: disk full'))
    await renderStatement()
    await screen.findByText('Compra t1')

    await fireEvent.press(screen.getByRole('button', { name: 'Exportar' }))

    expect(
      await screen.findByText(
        'Não foi possível exportar o extrato. Tente novamente.',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByText(/ENOSPC/)).not.toBeOnTheScreen()
    warn.mockRestore()
  })

  it('export tells when sharing is unavailable on the device', async () => {
    jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(false)
    await renderStatement()
    await screen.findByText('Compra t1')

    await fireEvent.press(screen.getByRole('button', { name: 'Exportar' }))

    expect(
      await screen.findByText('Não foi possível compartilhar neste aparelho.'),
    ).toBeOnTheScreen()
  })

  it('a new jump from Home with the same accounts resets the filters', async () => {
    const accounts: string[][] = []
    await renderStatement(
      {
        transactions: (search) => {
          accounts.push(search.getAll('accountId'))
          return jsonResponse(200, pageOf(1, 1, [transaction('t1')]))
        },
      },
      '/statement?accountId=a1,a2&at=1',
    )
    await screen.findByText('Compra t1')
    // The chip is on; turn it off, as the user clearing the filter would.
    await fireEvent.press(
      await screen.findByRole('button', { name: /Nubank/, selected: true }),
    )
    await waitFor(() => expect(accounts.at(-1)).toEqual([]))

    await act(async () => {
      router.setParams({ accountId: 'a1,a2', at: '2' })
    })

    await waitFor(() => expect(accounts.at(-1)).toEqual(['a1', 'a2']))
  })

  it('shows the sync status under the toolbar even with an empty list', async () => {
    const stub = withFetch((path, search) =>
      path.endsWith('/connections')
        ? jsonResponse(200, {
            connections: [
              {
                id: 'c1',
                connectorName: 'Nubank',
                status: 'UPDATED',
                consentExpiresAt: null,
                lastSyncedAt: new Date(
                  Date.now() - 3 * 3_600_000,
                ).toISOString(),
                lastError: null,
              },
            ],
          })
        : path.endsWith('/transactions')
          ? jsonResponse(200, pageOf(1, 1, []))
          : handle()(path, search),
    )
    const { store } = createMemoryStore({ [REFRESH_TOKEN_KEY]: 'refresh-1' })
    await renderTabsApp(store, '/statement')

    expect(
      await screen.findByText('Nenhuma transação neste período.'),
    ).toBeOnTheScreen()
    expect(
      await screen.findByText('Atualizado via Pluggy há 3 h'),
    ).toBeOnTheScreen()
    stub.restore()
  })

  it('opens the free period panel for a range that is not a whole month', async () => {
    await renderStatement({}, '/statement?from=2026-12-03&to=2026-12-20')
    await screen.findByText('Compra t1')

    expect(screen.getByLabelText('De')).toBeOnTheScreen()
    expect(screen.getByLabelText('Até')).toBeOnTheScreen()
  })

  it('does not commit a start date after the end date', async () => {
    const froms: (string | null)[] = []
    await renderStatement({
      transactions: (search) => {
        froms.push(search.get('from'))
        return jsonResponse(200, pageOf(1, 1, [transaction('t1')]))
      },
    })
    await screen.findByText('Compra t1')
    await fireEvent.press(screen.getByRole('button', { name: 'Período livre' }))
    const before = froms.length

    await fireEvent.changeText(screen.getByLabelText('De'), '31/12/2099')

    expect(
      await screen.findByText('A data inicial deve ser antes da final.'),
    ).toBeOnTheScreen()
    expect(froms.length).toBe(before)
  })

  it('opens the detail sheet when a transaction is pressed', async () => {
    await renderStatement()
    await fireEvent.press(await screen.findByLabelText(/^Compra t1/))

    expect(await screen.findByText('Transação')).toBeOnTheScreen()
    expect(screen.getByLabelText('Descrição')).toBeOnTheScreen()
  })

  it('opens the manual entry sheet from the floating button', async () => {
    await renderStatement()
    await screen.findByText('Compra t1')

    await fireEvent.press(screen.getByLabelText('Novo lançamento'))

    expect(await screen.findByText('Lançar manualmente')).toBeOnTheScreen()
  })

  it('shows the review card with the queue size', async () => {
    const group = (n: number) => ({ total: n, items: [] })
    await renderStatement({
      review: () =>
        jsonResponse(200, {
          recurrences: group(1),
          transfers: group(2),
          uncategorized: group(0),
        }),
    })

    expect(await screen.findByText('Para revisar (3)')).toBeOnTheScreen()
  })
})
