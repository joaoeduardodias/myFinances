import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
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
import { dismissRecurrence } from '@/http/recurrences'
import { confirmRecurrence, getTransactionReview } from '@/http/review'
import {
  listCategories,
  setTransactionCategory,
  setTransactionTransfer,
} from '@/http/transactions'

import { ReviewCard } from './review-card'

vi.mock('@myfinances/core/http/review', () => ({
  getTransactionReview: vi.fn(),
  confirmRecurrence: vi.fn(),
}))
vi.mock('@/http/transactions', () => ({
  listCategories: vi.fn(),
  setTransactionCategory: vi.fn(),
  setTransactionTransfer: vi.fn(),
}))
vi.mock('@/http/analysis', () => ({
  getTransactionSimilar: vi.fn(),
  saveTransactionRecurrence: vi.fn(),
  setTransactionDescription: vi.fn(),
  setTransactionNecessity: vi.fn(),
}))
vi.mock('@/http/recurrences', () => ({ dismissRecurrence: vi.fn() }))
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}))

function bankTx(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    accountId: 'a1',
    date: '2026-10-20',
    description: `Texto ${id}`,
    amountCents: -5000,
    category: null,
    isTransfer: false,
    source: 'PLUGGY',
    account: { name: 'Nubank', type: 'BANK' },
    transferAccount: 'Caixa',
    necessity: null,
    recurrenceId: null,
    installmentNumber: null,
    totalInstallments: null,
    descriptionLocked: false,
    categoryLocked: false,
    ...over,
  }
}

function suggestion(id: string, description: string) {
  return { id, description, expectedAmountCents: 12000, direction: 'OUT' }
}

function mockReview(partial: {
  recurrences?: unknown[]
  transfers?: unknown[]
  uncategorized?: unknown[]
}) {
  const group = (items: unknown[] = []) => ({ total: items.length, items })
  vi.mocked(getTransactionReview).mockResolvedValue({
    recurrences: group(partial.recurrences),
    transfers: group(partial.transfers),
    uncategorized: group(partial.uncategorized),
  } as never)
}

function renderReview() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <HideValuesProvider>
        <ReviewCard />
      </HideValuesProvider>
    </QueryClientProvider>,
  )
}

describe('review queue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(listCategories).mockResolvedValue(['Restaurante', 'Mercado'])
    vi.mocked(setTransactionTransfer).mockResolvedValue(undefined)
    vi.mocked(setTransactionCategory).mockResolvedValue(undefined)
    vi.mocked(confirmRecurrence).mockResolvedValue(undefined)
    vi.mocked(dismissRecurrence).mockResolvedValue(undefined)
    vi.mocked(setTransactionDescription).mockResolvedValue(undefined)
    vi.mocked(getTransactionSimilar).mockResolvedValue({
      similar: 0,
      canSaveRecurrence: false,
      recurrenceStatus: null,
    })
  })

  it('hides the card when the queue is empty', async () => {
    mockReview({})
    renderReview()

    await waitFor(() => expect(getTransactionReview).toHaveBeenCalled())
    expect(screen.queryByText(/Para revisar/)).not.toBeInTheDocument()
  })

  it('shows the total count', async () => {
    mockReview({
      recurrences: [suggestion('r1', 'Netflix')],
      transfers: [bankTx('t1'), bankTx('t2')],
      uncategorized: [bankTx('t3')],
    })
    renderReview()

    expect(
      await screen.findByRole('button', { name: /Para revisar \(4\)/ }),
    ).toBeInTheDocument()
  })

  it('confirming a transfer calls PATCH true and moves to the next item', async () => {
    mockReview({ transfers: [bankTx('t1'), bankTx('t2')] })
    const user = userEvent.setup()
    renderReview()

    await user.click(
      await screen.findByRole('button', { name: /Para revisar/ }),
    )
    expect(await screen.findByText('Texto t1')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Está certo' }))

    await waitFor(() =>
      expect(setTransactionTransfer).toHaveBeenCalledWith('t1', true),
    )
    expect(await screen.findByText('Texto t2')).toBeVisible()
  })

  it('"Não é transferência" calls PATCH false', async () => {
    mockReview({ transfers: [bankTx('t1')] })
    const user = userEvent.setup()
    renderReview()

    await user.click(
      await screen.findByRole('button', { name: /Para revisar/ }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Não é transferência' }),
    )

    await waitFor(() =>
      expect(setTransactionTransfer).toHaveBeenCalledWith('t1', false),
    )
  })

  it('confirms and dismisses a suggested recurrence', async () => {
    mockReview({
      recurrences: [suggestion('r1', 'Netflix'), suggestion('r2', 'Spotify')],
    })
    const user = userEvent.setup()
    renderReview()

    await user.click(
      await screen.findByRole('button', { name: /Para revisar/ }),
    )
    expect(await screen.findByText('Netflix')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(confirmRecurrence).toHaveBeenCalledWith('r1'))

    expect(await screen.findByText('Spotify')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Descartar' }))
    await waitFor(() => expect(dismissRecurrence).toHaveBeenCalledWith('r2'))
  })

  async function chooseCategory(
    user: ReturnType<typeof userEvent.setup>,
    similar: number,
  ) {
    vi.mocked(getTransactionSimilar).mockResolvedValue({
      similar,
      canSaveRecurrence: false,
      recurrenceStatus: null,
    })
    mockReview({
      uncategorized: [bankTx('t1', { transferAccount: null }), bankTx('t2')],
    })
    renderReview()
    await user.click(
      await screen.findByRole('button', { name: /Para revisar/ }),
    )
    await user.selectOptions(
      await screen.findByLabelText('Categoria'),
      'Mercado',
    )
    await waitFor(() =>
      expect(getTransactionSimilar).toHaveBeenCalledWith('t1'),
    )
  }

  it('choosing a category saves it directly without identical ones', async () => {
    const user = userEvent.setup()
    await chooseCategory(user, 0)
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(setTransactionCategory).toHaveBeenCalledWith(
        't1',
        'Mercado',
        false,
      ),
    )
    expect(await screen.findByText('Texto t2')).toBeVisible()
  })

  it('keeps Salvar disabled until a category is chosen', async () => {
    mockReview({ uncategorized: [bankTx('t1')] })
    const user = userEvent.setup()
    renderReview()
    await user.click(
      await screen.findByRole('button', { name: /Para revisar/ }),
    )

    expect(await screen.findByRole('button', { name: 'Salvar' })).toBeDisabled()
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Mercado')
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled()
  })

  it('asks about identical ones and applies to all when confirmed', async () => {
    const user = userEvent.setup()
    await chooseCategory(user, 2)
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(screen.getByText(/Há outras 2 transações iguais/)).toBeVisible()
    expect(setTransactionCategory).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole('button', { name: 'Confirmar para todas' }),
    )

    await waitFor(() =>
      expect(setTransactionCategory).toHaveBeenCalledWith(
        't1',
        'Mercado',
        true,
      ),
    )
    expect(await screen.findByText('Texto t2')).toBeVisible()
  })

  it('asks about identical ones and saves only this one on request', async () => {
    const user = userEvent.setup()
    await chooseCategory(user, 2)
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await user.click(screen.getByRole('button', { name: 'Só nesta' }))

    await waitFor(() =>
      expect(setTransactionCategory).toHaveBeenCalledWith(
        't1',
        'Mercado',
        false,
      ),
    )
  })

  it('masks reais when values are hidden', async () => {
    localStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    mockReview({ transfers: [bankTx('t1')] })
    const user = userEvent.setup()
    renderReview()

    await user.click(
      await screen.findByRole('button', { name: /Para revisar/ }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('R$ •••••')
    expect(dialog.textContent).not.toMatch(/R\$\s?\d/)
  })

  it('review later skips without saving', async () => {
    mockReview({ transfers: [bankTx('t1'), bankTx('t2')] })
    const user = userEvent.setup()
    renderReview()

    await user.click(
      await screen.findByRole('button', { name: /Para revisar/ }),
    )
    expect(await screen.findByText('Texto t1')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Revisar depois' }))

    expect(await screen.findByText('Texto t2')).toBeVisible()
    expect(setTransactionTransfer).not.toHaveBeenCalled()
  })
})
