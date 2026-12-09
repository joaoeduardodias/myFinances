import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  HIDE_VALUES_STORAGE_KEY,
  HideValuesProvider,
} from '@/components/hide-values'
import {
  getTransactionSimilar,
  setTransactionDescription,
} from '@/http/analysis'
import {
  deleteTransaction,
  listCategories,
  setTransactionCategory,
  setTransactionTransfer,
  type Transaction,
} from '@/http/transactions'

import { TransactionDetailDialog } from './transaction-detail-dialog'

vi.mock('@/http/transactions', () => ({
  listCategories: vi.fn(),
  setTransactionCategory: vi.fn(),
  setTransactionTransfer: vi.fn(),
  deleteTransaction: vi.fn(),
}))
vi.mock('@/http/analysis', () => ({
  getTransactionSimilar: vi.fn(),
  saveTransactionRecurrence: vi.fn(),
  setTransactionDescription: vi.fn(),
  setTransactionNecessity: vi.fn(),
}))
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}))

function tx(over: Partial<Transaction> = {}): Transaction {
  return {
    id: 't1',
    accountId: 'a1',
    date: '2026-10-20',
    description: 'Mercado',
    amountCents: -5000,
    category: 'Restaurante',
    isTransfer: false,
    source: 'PLUGGY',
    account: { name: 'Nubank', type: 'BANK' },
    transferAccount: null,
    necessity: null,
    recurrenceId: null,
    installmentNumber: null,
    totalInstallments: null,
    descriptionLocked: false,
    categoryLocked: false,
    ...over,
  }
}

function renderDetail(transaction: Transaction, onClose = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <HideValuesProvider>
        <TransactionDetailDialog transaction={transaction} onClose={onClose} />
      </HideValuesProvider>
    </QueryClientProvider>,
  )
  return { onClose, client }
}

describe('TransactionDetailDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(listCategories).mockResolvedValue(['Restaurante', 'Mercado'])
    vi.mocked(getTransactionSimilar).mockResolvedValue({
      similar: 0,
      canSaveRecurrence: false,
      recurrenceStatus: null,
    })
    vi.mocked(setTransactionTransfer).mockResolvedValue(undefined)
    vi.mocked(setTransactionCategory).mockResolvedValue(undefined)
    vi.mocked(setTransactionDescription).mockResolvedValue(undefined)
    vi.mocked(deleteTransaction).mockResolvedValue(undefined)
  })

  it('offers every control but delete on a bank debit', async () => {
    renderDetail(tx())

    expect(await screen.findByLabelText('Descrição')).toBeInTheDocument()
    expect(screen.getByLabelText('Categoria')).toBeInTheDocument()
    expect(screen.getByLabelText('Marca')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Marcar como transferência' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Apagar lançamento' }),
    ).not.toBeInTheDocument()
  })

  it('hides the transfer control on a card purchase', async () => {
    renderDetail(tx({ account: { name: 'Visa', type: 'CREDIT' } }))

    expect(await screen.findByLabelText('Marca')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /transferência/ }),
    ).not.toBeInTheDocument()
  })

  it('hides necessity on a credit', async () => {
    renderDetail(tx({ amountCents: 9000 }))

    expect(await screen.findByLabelText('Categoria')).toBeInTheDocument()
    expect(screen.queryByLabelText('Marca')).not.toBeInTheDocument()
  })

  it('offers only description and unmarking on a transfer', async () => {
    renderDetail(tx({ isTransfer: true }))

    expect(await screen.findByLabelText('Descrição')).toBeInTheDocument()
    expect(screen.queryByLabelText('Categoria')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Marca')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Desfazer transferência' }),
    ).toBeInTheDocument()
  })

  it('offers delete on a manual entry', async () => {
    renderDetail(
      tx({ source: 'MANUAL', account: { name: 'Carteira', type: 'WALLET' } }),
    )

    expect(
      await screen.findByRole('button', { name: 'Apagar lançamento' }),
    ).toBeInTheDocument()
  })

  it('saving description and category asks about identical ones', async () => {
    vi.mocked(getTransactionSimilar).mockResolvedValue({
      similar: 2,
      canSaveRecurrence: false,
      recurrenceStatus: null,
    })
    const user = userEvent.setup()
    const { onClose } = renderDetail(tx())

    const description = await screen.findByLabelText('Descrição')
    await user.clear(description)
    await user.type(description, 'Supermercado')
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Mercado')
    await waitFor(() => expect(getTransactionSimilar).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(screen.getByText(/Há outras 2 transações iguais/)).toBeVisible()
    await user.click(
      screen.getByRole('button', { name: 'Confirmar para todas' }),
    )

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(setTransactionDescription).toHaveBeenCalledWith(
      't1',
      'Supermercado',
      true,
    )
    expect(setTransactionCategory).toHaveBeenCalledWith('t1', 'Mercado', true)
  })

  it('deletes a manual entry after confirming', async () => {
    const user = userEvent.setup()
    const { onClose } = renderDetail(
      tx({ source: 'MANUAL', account: { name: 'Carteira', type: 'WALLET' } }),
    )

    await user.click(
      await screen.findByRole('button', { name: 'Apagar lançamento' }),
    )
    const confirm = await screen.findByRole('alertdialog')
    expect(within(confirm).getByText('Apagar este lançamento?')).toBeVisible()
    expect(deleteTransaction).not.toHaveBeenCalled()
    await user.click(within(confirm).getByRole('button', { name: 'Apagar' }))

    await waitFor(() => expect(deleteTransaction).toHaveBeenCalledWith('t1'))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('marks a bank debit as transfer', async () => {
    const user = userEvent.setup()
    const { onClose } = renderDetail(tx())

    await user.click(
      await screen.findByRole('button', { name: 'Marcar como transferência' }),
    )

    await waitFor(() =>
      expect(setTransactionTransfer).toHaveBeenCalledWith('t1', true),
    )
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('marks the analysis stale after marking a transfer and after deleting', async () => {
    const user = userEvent.setup()
    const first = renderDetail(tx())
    first.client.setQueryData(['analysis', 'seed'], {})
    await user.click(
      await screen.findByRole('button', { name: 'Marcar como transferência' }),
    )
    await waitFor(() =>
      expect(
        first.client.getQueryState(['analysis', 'seed'])?.isInvalidated,
      ).toBe(true),
    )
    cleanup()

    const second = renderDetail(
      tx({ source: 'MANUAL', account: { name: 'Carteira', type: 'WALLET' } }),
    )
    second.client.setQueryData(['analysis', 'seed'], {})
    await user.click(
      await screen.findByRole('button', { name: 'Apagar lançamento' }),
    )
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Apagar' }))
    await waitFor(() =>
      expect(
        second.client.getQueryState(['analysis', 'seed'])?.isInvalidated,
      ).toBe(true),
    )
  })

  it('masks reais when values are hidden', async () => {
    localStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    renderDetail(tx())

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('R$ •••••')
    expect(dialog.textContent).not.toMatch(/R\$\s?\d/)
  })
})
