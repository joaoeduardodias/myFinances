import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HTTPError } from 'ky'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HideValuesProvider } from '@/components/hide-values'
import { getTransactionSimilar } from '@/http/analysis'
import { listConnections } from '@/http/connections'
import { getDashboard } from '@/http/dashboard'
import { getTransactionReview } from '@/http/review'
import {
  createManualTransaction,
  deleteTransaction,
  exportTransactions,
  listAccounts,
  listCategories,
  listTransactions,
  setTransactionCategory,
  setTransactionTransfer,
} from '@/http/transactions'

import { Transactions } from './transactions'

vi.mock('@/http/transactions', () => ({
  listAccounts: vi.fn(),
  listCategories: vi.fn(),
  listTransactions: vi.fn(),
  exportTransactions: vi.fn(),
  setTransactionCategory: vi.fn(),
  setTransactionTransfer: vi.fn(),
  createManualTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
}))
vi.mock('@myfinances/core/http/review', () => ({
  getTransactionReview: vi.fn(),
  confirmRecurrence: vi.fn(),
}))
vi.mock('@/http/analysis', () => ({ getTransactionSimilar: vi.fn() }))
vi.mock('@/http/dashboard', () => ({ getDashboard: vi.fn() }))
vi.mock('@/http/connections', () => ({ listConnections: vi.fn() }))
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}))

function tx(over: Record<string, unknown> = {}) {
  return {
    id: 't1',
    date: '2026-10-20',
    description: 'Mercado',
    amountCents: -5000,
    category: 'Restaurante',
    isTransfer: false,
    source: 'PLUGGY',
    account: { name: 'Nubank', type: 'BANK' },
    transferAccount: null,
    recurrenceId: null,
    installmentNumber: null,
    totalInstallments: null,
    ...over,
  }
}

const dashboard = {
  banks: {
    totalCents: 100940,
    groups: [
      {
        key: '237',
        kind: 'BANK',
        name: 'Bradesco',
        logoUrl: null,
        balanceCents: 55823,
        accounts: [
          { id: 'a1', name: 'Banco Bradesco', balanceCents: 55823 },
          { id: 'a2', name: 'Poupança', balanceCents: 0 },
        ],
      },
    ],
  },
  cards: {
    items: [{ id: 'k1', name: 'Elo Mais', balanceCents: 1000 }],
  },
}

const emptyTotals = { incomeCents: 0, expenseCents: 0, netCents: 0 }

function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: width,
  })
}

function LocationProbe() {
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="search">{useLocation().search}</output>
      <button type="button" onClick={() => navigate('/transacoes?q=boleto')}>
        Simular link externo
      </button>
    </>
  )
}

interface RenderOptions {
  url?: string
  totals?: typeof emptyTotals
  days?: { date: string; netCents: number }[]
  total?: number
  page?: number
  hideValues?: boolean
  client?: QueryClient
}

function renderPage(
  transactions = [tx()],
  totalPages = 1,
  options: RenderOptions = {},
) {
  vi.mocked(listAccounts).mockResolvedValue([])
  vi.mocked(listCategories).mockResolvedValue(['Restaurante', 'Uber e táxi'])
  vi.mocked(listTransactions).mockResolvedValue({
    transactions,
    page: options.page ?? 1,
    totalPages,
    total: options.total ?? transactions.length,
    totals: options.totals ?? emptyTotals,
    days: options.days ?? [],
  } as never)
  const client =
    options.client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
  return render(
    <QueryClientProvider client={client}>
      <HideValuesProvider>
        <MemoryRouter initialEntries={[options.url ?? '/transacoes']}>
          <Transactions />
          <LocationProbe />
        </MemoryRouter>
      </HideValuesProvider>
    </QueryClientProvider>,
  )
}

const lastRequest = () =>
  vi.mocked(listTransactions).mock.calls.at(-1)?.[0] as unknown

describe('Transactions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(listConnections).mockResolvedValue([])
    vi.mocked(getTransactionReview).mockResolvedValue({
      recurrences: { total: 0, items: [] },
      transfers: { total: 0, items: [] },
      uncategorized: { total: 0, items: [] },
    })
    vi.mocked(getDashboard).mockResolvedValue(dashboard as never)
    vi.mocked(setTransactionCategory).mockResolvedValue(undefined)
    vi.mocked(setTransactionTransfer).mockResolvedValue(undefined)
    vi.mocked(createManualTransaction).mockResolvedValue(undefined)
    vi.mocked(deleteTransaction).mockResolvedValue(undefined)
    vi.mocked(getTransactionSimilar).mockResolvedValue({
      similar: 0,
      canSaveRecurrence: false,
      recurrenceStatus: null,
    })
  })

  it('opens the detail dialog from a row', async () => {
    const user = userEvent.setup()
    renderPage([tx()])

    await user.click(await screen.findByRole('button', { name: /^Mercado/ }))

    expect(
      await screen.findByRole('dialog', { name: 'Transação' }),
    ).toBeVisible()
  })

  it('lists transactions with signed, colored amounts', async () => {
    renderPage([
      tx(),
      tx({ id: 't2', description: 'Salário', amountCents: 100000 }),
    ])
    expect(await screen.findByText('Mercado')).toBeInTheDocument()
    expect(screen.getByText('-R$ 50,00')).toHaveClass('text-destructive')
    expect(screen.getByText('R$ 1.000,00')).not.toHaveClass('text-destructive')
    expect(screen.getAllByText('20/10/2026')).toHaveLength(2)
  })

  it('changes the category through the API', async () => {
    const user = userEvent.setup()
    renderPage()
    const select = await screen.findByRole('combobox', {
      name: 'Categoria de Mercado',
    })
    await user.selectOptions(select, 'Uber e táxi')
    await waitFor(() =>
      expect(setTransactionCategory).toHaveBeenCalledWith(
        't1',
        'Uber e táxi',
        false,
      ),
    )
    expect(toast).not.toHaveBeenCalled()
  })

  it('com iguais, oferece aplicar nelas e só aplica ao confirmar', async () => {
    vi.mocked(getTransactionSimilar).mockResolvedValue({
      similar: 3,
      canSaveRecurrence: false,
      recurrenceStatus: null,
    })
    const user = userEvent.setup()
    renderPage()
    const select = await screen.findByRole('combobox', {
      name: 'Categoria de Mercado',
    })
    await user.selectOptions(select, 'Uber e táxi')
    await waitFor(() => expect(toast).toHaveBeenCalled())
    expect(setTransactionCategory).toHaveBeenCalledTimes(1)
    const [message, options] = vi.mocked(toast).mock.calls[0]
    expect(message).toBe('Há outras 3 iguais (mesmo texto, valor e conta).')
    const action = options?.action as { label: string; onClick: () => void }
    expect(action.label).toBe('Aplicar nelas')
    action.onClick()
    await waitFor(() =>
      expect(setTransactionCategory).toHaveBeenLastCalledWith(
        't1',
        'Uber e táxi',
        true,
      ),
    )
    expect(getTransactionSimilar).toHaveBeenCalledTimes(1)
  })

  it('toggles the transfer flag', async () => {
    const user = userEvent.setup()
    renderPage([tx({ isTransfer: true, transferAccount: 'Caixa' })])
    expect(
      await screen.findByText('Transferência entre contas'),
    ).toBeInTheDocument()
    expect(screen.getByText('Nubank → Caixa')).toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: 'Categoria de Mercado' }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Desfazer transferência: Mercado' }),
    )
    await waitFor(() =>
      expect(setTransactionTransfer).toHaveBeenCalledWith('t1', false),
    )
  })

  it('marks the review stale after changing the category, the transfer, deleting or creating', async () => {
    const user = userEvent.setup()
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const isStale = () =>
      client.getQueryState(['transaction-review', 'seed'])?.isInvalidated
    const reseed = () => client.setQueryData(['transaction-review', 'seed'], {})
    renderPage(
      [tx(), tx({ id: 't2', description: 'Pix', source: 'MANUAL' })],
      1,
      { client },
    )
    await screen.findByText('Pix')

    reseed()
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Categoria de Mercado' }),
      'Uber e táxi',
    )
    await waitFor(() => expect(isStale()).toBe(true))

    reseed()
    await user.click(
      screen.getByRole('button', {
        name: 'Marcar como transferência: Mercado',
      }),
    )
    await waitFor(() => expect(isStale()).toBe(true))

    reseed()
    await user.click(screen.getByRole('button', { name: 'Excluir: Pix' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(isStale()).toBe(true))

    reseed()
    await user.click(screen.getByRole('button', { name: 'Lançar manualmente' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Café')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '20,00')
    await user.click(
      within(dialog).getByRole('button', { name: 'Lançar saída' }),
    )
    await waitFor(() => expect(isStale()).toBe(true))
  })

  it('sends a negative amount for a manual expense of 20,00', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Mercado')
    await user.click(screen.getByRole('button', { name: 'Lançar manualmente' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Café')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '20,00')
    await user.click(
      within(dialog).getByRole('button', { name: 'Lançar saída' }),
    )
    await waitFor(() =>
      expect(createManualTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ description: 'Café', amountCents: -2000 }),
      ),
    )
  })

  it('sends a positive amount when income is chosen', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Mercado')
    await user.click(screen.getByRole('button', { name: 'Lançar manualmente' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Venda')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '1.234,56')
    await user.click(within(dialog).getByRole('radio', { name: 'Entrada' }))
    await user.click(
      within(dialog).getByRole('button', { name: 'Lançar entrada' }),
    )
    await waitFor(() =>
      expect(createManualTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ amountCents: 123456 }),
      ),
    )
  })

  it('sends the chosen category with a manual entry', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Mercado')
    await user.click(screen.getByRole('button', { name: 'Lançar manualmente' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Feira')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '50,00')
    await user.selectOptions(
      within(dialog).getByLabelText('Categoria'),
      'Restaurante',
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Lançar saída' }),
    )
    await waitFor(() =>
      expect(createManualTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'Restaurante' }),
      ),
    )
  })

  it('does not submit an invalid amount', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Mercado')
    await user.click(screen.getByRole('button', { name: 'Lançar manualmente' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Descrição'), 'X')
    await user.click(
      within(dialog).getByRole('button', { name: 'Lançar saída' }),
    )
    expect(
      await within(dialog).findByText('Informe um valor válido'),
    ).toBeInTheDocument()
    expect(createManualTransaction).not.toHaveBeenCalled()
  })

  it('only offers delete for manual transactions', async () => {
    const user = userEvent.setup()
    renderPage([tx(), tx({ id: 't2', description: 'Pix', source: 'MANUAL' })])
    await screen.findByText('Pix')
    expect(screen.getAllByRole('button', { name: /^Excluir/ })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Excluir: Pix' }))
    expect(deleteTransaction).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(deleteTransaction).toHaveBeenCalledWith('t2'))
  })

  it('shows an alert on load failure', async () => {
    vi.mocked(listAccounts).mockResolvedValue([])
    vi.mocked(listCategories).mockResolvedValue([])
    vi.mocked(listTransactions).mockRejectedValue(new Error('x'))
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Transactions />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as transações',
    )
  })

  it('paginates', async () => {
    const user = userEvent.setup()
    renderPage([tx()], 3)
    await screen.findByText('Mercado')
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Próxima' }))
    await waitFor(() =>
      expect(listTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 }),
      ),
    )
  })

  it('sorts by the clicked column on the server', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Mercado')
    expect(listTransactions).toHaveBeenLastCalledWith(
      expect.objectContaining({ sort: { column: 'date', order: 'desc' } }),
    )
    const header = screen.getByRole('columnheader', { name: 'Valor' })
    await user.click(within(header).getByRole('button'))
    await waitFor(() =>
      expect(listTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sort: { column: 'amount', order: 'asc' },
          page: 1,
        }),
      ),
    )
    expect(header).toHaveAttribute('aria-sort', 'ascending')
    await user.click(within(header).getByRole('button'))
    await waitFor(() =>
      expect(listTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: { column: 'amount', order: 'desc' } }),
      ),
    )
  })

  describe('statement', () => {
    afterEach(() => setViewport(1024))

    it('lists card purchases with the card account type', async () => {
      renderPage([
        tx({
          account: { name: 'Elo Mais', type: 'CREDIT' },
          installmentNumber: 2,
          totalInstallments: 6,
        }),
      ])
      const table = await screen.findByRole('table')
      expect(within(table).getAllByText('Elo Mais').length).toBeGreaterThan(0)
      expect(screen.getByText('2/6')).toBeInTheDocument()
    })

    it('hides the transfer action on card purchases but keeps it on card credits', async () => {
      renderPage([
        tx({ account: { name: 'Elo Mais', type: 'CREDIT' } }),
        tx({
          id: 't2',
          description: 'Estorno',
          amountCents: 2000,
          account: { name: 'Elo Mais', type: 'CREDIT' },
        }),
      ])
      await screen.findByRole('table')
      expect(
        screen.queryByRole('button', {
          name: 'Marcar como transferência: Mercado',
        }),
      ).not.toBeInTheDocument()
      expect(
        screen.getByRole('button', {
          name: 'Marcar como transferência: Estorno',
        }),
      ).toBeInTheDocument()
    })

    it('shows the badges of recurring and transfer transactions', async () => {
      renderPage([
        tx({ recurrenceId: 'r1' }),
        tx({ id: 't2', isTransfer: true, transferAccount: 'Caixa' }),
      ])
      expect(await screen.findByText('Recorrente')).toBeInTheDocument()
      const table = screen.getByRole('table')
      expect(within(table).getAllByText('Transferência')).not.toHaveLength(0)
    })

    it('search updates the URL and the request', async () => {
      const user = userEvent.setup()
      renderPage([tx()], 1, { url: '/transacoes?page=2' })
      await screen.findByText('Mercado')
      await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'pix')
      await waitFor(() =>
        expect(screen.getByTestId('search')).toHaveTextContent('q=pix'),
      )
      expect(screen.getByTestId('search')).not.toHaveTextContent('page=')
      expect(lastRequest()).toMatchObject({ q: 'pix', page: 1 })
    })

    it('debounces the search before touching the URL', async () => {
      const user = userEvent.setup()
      renderPage()
      await screen.findByText('Mercado')
      await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'pix')
      expect(screen.getByTestId('search')).not.toHaveTextContent('q=')
    })

    it('keeps the trailing space while typing after the debounce', async () => {
      const user = userEvent.setup()
      renderPage([tx()], 1, { url: '/transacoes' })
      await screen.findByText('Mercado')
      const box = screen.getByRole('searchbox', { name: 'Buscar' })
      await user.type(box, 'cafe ')
      await waitFor(() =>
        expect(screen.getByTestId('search')).toHaveTextContent('q=cafe'),
      )
      expect(box).toHaveValue('cafe ')
    })

    it('search input follows an external change of q', async () => {
      const user = userEvent.setup()
      renderPage([tx()], 1, { url: '/transacoes?q=pix' })
      const input = await screen.findByRole('searchbox', { name: 'Buscar' })
      expect(input).toHaveValue('pix')
      // The route changes q without the user typing (e.g. a link or back button).
      await user.click(
        screen.getByRole('button', { name: 'Simular link externo' }),
      )
      await waitFor(() => expect(input).toHaveValue('boleto'))
    })

    it('bank chip filters by all accounts of the bank', async () => {
      const user = userEvent.setup()
      renderPage()
      await screen.findByText('Mercado')
      const chip = await screen.findByRole('button', { name: /Bradesco/ })
      expect(chip).toHaveAttribute('aria-pressed', 'false')
      await user.click(chip)
      await waitFor(() =>
        expect(lastRequest()).toMatchObject({ accountIds: ['a1', 'a2'] }),
      )
      expect(screen.getByTestId('search')).toHaveTextContent(
        'accountId=a1&accountId=a2',
      )
      expect(chip).toHaveAttribute('aria-pressed', 'true')
      await user.click(chip)
      await waitFor(() =>
        expect(lastRequest()).toMatchObject({ accountIds: [] }),
      )
    })

    it('shows the bank chip active for a link with all its accounts', async () => {
      renderPage([tx()], 1, { url: '/transacoes?accountId=a1&accountId=a2' })
      const chip = await screen.findByRole('button', { name: /Bradesco/ })
      expect(chip).toHaveAttribute('aria-pressed', 'true')
      expect(lastRequest()).toMatchObject({ accountIds: ['a1', 'a2'] })
    })

    it('card chip filters by the card account', async () => {
      const user = userEvent.setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: /Elo Mais/ }))
      await waitFor(() =>
        expect(lastRequest()).toMatchObject({ accountIds: ['k1'] }),
      )
    })

    it('account type, source and kind filters go to the URL', async () => {
      const user = userEvent.setup()
      renderPage()
      await screen.findByText('Mercado')
      await user.selectOptions(
        screen.getByLabelText('Tipo de conta'),
        'Cartão de crédito',
      )
      await user.selectOptions(screen.getByLabelText('Origem'), 'Lançado à mão')
      await user.selectOptions(screen.getByLabelText('Tipo'), 'Entradas')
      await waitFor(() =>
        expect(lastRequest()).toMatchObject({
          accountType: 'CREDIT',
          source: 'MANUAL',
          kind: 'income',
        }),
      )
      const search = screen.getByTestId('search')
      expect(search).toHaveTextContent('accountType=CREDIT')
      expect(search).toHaveTextContent('source=MANUAL')
      expect(search).toHaveTextContent('kind=income')
    })

    it('previous month arrow loads the previous month', async () => {
      const user = userEvent.setup()
      renderPage([tx()], 1, {
        url: '/transacoes?from=2026-10-01&to=2026-10-31',
      })
      await screen.findByText('Mercado')
      expect(screen.getByText('outubro de 2026')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
      await waitFor(() =>
        expect(lastRequest()).toMatchObject({
          from: '2026-09-01',
          to: '2026-09-30',
        }),
      )
    })

    it('custom period sends from and to', async () => {
      const user = userEvent.setup()
      renderPage()
      await screen.findByText('Mercado')
      await user.click(screen.getByRole('button', { name: 'Período livre' }))
      fireEvent.change(screen.getByLabelText('De'), {
        target: { value: '2026-08-10' },
      })
      fireEvent.change(screen.getByLabelText('Até'), {
        target: { value: '2026-08-20' },
      })
      await waitFor(() =>
        expect(lastRequest()).toMatchObject({
          from: '2026-08-10',
          to: '2026-08-20',
        }),
      )
    })

    it('shows income, expense and net of the filter', async () => {
      renderPage([tx()], 1, {
        totals: {
          incomeCents: 500000,
          expenseCents: -120000,
          netCents: 380000,
        },
      })
      const summary = await screen.findByRole('region', {
        name: 'Resumo do período',
      })
      expect(within(summary).getByText('Entradas')).toBeInTheDocument()
      expect(within(summary).getByText('R$ 5.000,00')).toBeInTheDocument()
      expect(within(summary).getByText('-R$ 1.200,00')).toBeInTheDocument()
      expect(within(summary).getByText('R$ 3.800,00')).toBeInTheDocument()
    })

    it('groups by day with the day net on mobile', async () => {
      setViewport(390)
      const today = new Date().toLocaleDateString('en-CA', {
        timeZone: 'America/Sao_Paulo',
      })
      renderPage(
        [
          tx({ id: 't1', date: today, amountCents: -5000 }),
          tx({ id: 't2', date: today, description: 'Pão', amountCents: -3000 }),
          tx({ id: 't3', date: '2020-01-05', description: 'Antiga' }),
        ],
        1,
        {
          days: [
            { date: today, netCents: -8000 },
            { date: '2020-01-05', netCents: -5000 },
          ],
        },
      )
      const hoje = await screen.findByRole('region', { name: 'Hoje' })
      expect(within(hoje).getByText('-R$ 80,00')).toBeInTheDocument()
      expect(within(hoje).getByText('Pão')).toBeInTheDocument()
      expect(
        screen.getByRole('region', { name: '05 de janeiro de 2020' }),
      ).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })

    it('shows the origin column on desktop', async () => {
      renderPage([tx(), tx({ id: 't2', description: 'Pix', source: 'MANUAL' })])
      await screen.findByText('Pix')
      expect(
        screen.getByRole('columnheader', { name: 'Origem' }),
      ).toBeInTheDocument()
      const table = screen.getByRole('table')
      expect(within(table).getByText('Pluggy')).toBeInTheDocument()
      expect(within(table).getByText('Lançado à mão')).toBeInTheDocument()
    })

    it('export downloads the csv with the file name', async () => {
      const user = userEvent.setup()
      const createObjectURL = vi.fn(() => 'blob:extrato')
      const revokeObjectURL = vi.fn()
      Object.assign(URL, { createObjectURL, revokeObjectURL })
      const downloads: string[] = []
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
        function (this: HTMLAnchorElement) {
          downloads.push(`${this.download}|${this.href}`)
        },
      )
      vi.mocked(exportTransactions).mockResolvedValue({
        fileName: 'extrato-2026-10.csv',
        bytes: new Uint8Array([239, 187, 191, 97]),
      })
      renderPage()
      await screen.findByText('Mercado')
      await user.click(screen.getByRole('button', { name: 'Exportar' }))
      await waitFor(() => expect(downloads).toHaveLength(1))
      expect(downloads[0]).toBe('extrato-2026-10.csv|blob:extrato')
      const blob = (createObjectURL.mock.calls[0] as unknown[])[0] as Blob
      expect(blob.type).toBe('text/csv;charset=utf-8')
      await waitFor(() =>
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:extrato'),
      )
      expect(exportTransactions).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1 }),
      )
    })

    it('export shows the API message when the period is too big', async () => {
      const user = userEvent.setup()
      vi.mocked(exportTransactions).mockRejectedValue(
        new HTTPError(
          new Response(
            JSON.stringify({ message: 'Período grande demais para exportar.' }),
            { status: 422, headers: { 'content-type': 'application/json' } },
          ),
          new Request('http://localhost/transactions/export'),
          {} as never,
        ),
      )
      renderPage()
      await screen.findByText('Mercado')
      await user.click(screen.getByRole('button', { name: 'Exportar' }))
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          'Período grande demais para exportar.',
        ),
      )
    })

    it('shows the total count only on the last page and the sync age', async () => {
      vi.mocked(listConnections).mockResolvedValue([
        {
          id: 'c1',
          lastSyncedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
        },
        { id: 'c2', lastSyncedAt: null },
      ] as never)
      renderPage([tx(), tx({ id: 't2' })], 3, { total: 102, page: 3 })
      expect(
        await screen.findByText('Todas as 102 transações do período'),
      ).toBeInTheDocument()
      expect(
        await screen.findByText('Atualizado via Pluggy há 3 h'),
      ).toBeInTheDocument()
    })

    it('shows the sync age right under the toolbar, before the list', async () => {
      vi.mocked(listConnections).mockResolvedValue([
        {
          id: 'c1',
          lastSyncedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
        },
      ] as never)
      renderPage()
      const status = await screen.findByText('Atualizado via Pluggy há 3 h')
      const table = await screen.findByRole('table')
      expect(
        status.compareDocumentPosition(table) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })

    it('does not show the total count before the last page', async () => {
      renderPage([tx()], 3)
      await screen.findByText('Mercado')
      expect(screen.queryByText(/^Todas as/)).not.toBeInTheDocument()
    })

    it('eye hides totals, day nets and amounts', async () => {
      setViewport(390)
      const user = userEvent.setup()
      renderPage([tx({ date: '2026-10-20' })], 1, {
        totals: { incomeCents: 500000, expenseCents: -5000, netCents: 495000 },
        days: [{ date: '2026-10-20', netCents: -5000 }],
      })
      expect(await screen.findByText('R$ 5.000,00')).toBeInTheDocument()
      expect(screen.getAllByText('-R$ 50,00').length).toBeGreaterThan(0)
      await user.click(screen.getByRole('button', { name: 'Esconder valores' }))
      expect(screen.queryByText('R$ 5.000,00')).not.toBeInTheDocument()
      expect(screen.queryByText('-R$ 50,00')).not.toBeInTheDocument()
      expect(screen.queryByText('R$ 4.950,00')).not.toBeInTheDocument()
    })
  })
})
