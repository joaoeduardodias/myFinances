import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { HIDE_VALUES_STORAGE_KEY } from '@/components/hide-values'
import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'
import { ReviewCard } from './review-sheet'

beforeEach(async () => {
  await AsyncStorage.clear()
})
afterEach(restoreFetch)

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

function stubReview(
  partial: {
    recurrences?: unknown[]
    transfers?: unknown[]
    uncategorized?: unknown[]
  },
  similar = 0,
) {
  const group = (items: unknown[] = []) => ({ total: items.length, items })
  return withFetch((path) => {
    if (path.endsWith('/transactions/review')) {
      return jsonResponse(200, {
        recurrences: group(partial.recurrences),
        transfers: group(partial.transfers),
        uncategorized: group(partial.uncategorized),
      })
    }
    if (path.endsWith('/categories')) {
      return jsonResponse(200, { categories: ['Restaurante', 'Mercado'] })
    }
    if (path.endsWith('/similar')) {
      return jsonResponse(200, {
        similar,
        canSaveRecurrence: false,
        recurrenceStatus: null,
      })
    }
    return new Response(null, { status: 204 })
  })
}

function writes(stubbed: ReturnType<typeof stubReview>) {
  return stubbed.calls.filter(
    (call) => !/\/(review|categories|similar)$/.test(call.path),
  )
}

async function openReview() {
  await renderWithApi(<ReviewCard />)
  await fireEvent.press(await screen.findByText(/Para revisar/))
}

describe('review queue', () => {
  it('hides the card when the queue is empty', async () => {
    const stubbed = stubReview({})
    await renderWithApi(<ReviewCard />)

    await waitFor(() =>
      expect(stubbed.calls.some((call) => call.path.endsWith('/review'))).toBe(
        true,
      ),
    )
    expect(screen.queryByText(/Para revisar/)).not.toBeOnTheScreen()
  })

  it('shows the total count', async () => {
    stubReview({
      recurrences: [suggestion('r1', 'Netflix')],
      transfers: [bankTx('t1'), bankTx('t2')],
      uncategorized: [bankTx('t3')],
    })
    await renderWithApi(<ReviewCard />)

    expect(await screen.findByText('Para revisar (4)')).toBeOnTheScreen()
  })

  it('confirming a transfer calls PATCH true and moves to the next item', async () => {
    const stubbed = stubReview({ transfers: [bankTx('t1'), bankTx('t2')] })
    await openReview()

    expect(await screen.findByText('Texto t1')).toBeOnTheScreen()
    await fireEvent.press(screen.getByText('Está certo'))

    expect(await screen.findByText('Texto t2')).toBeOnTheScreen()
    expect(writes(stubbed)).toEqual([
      { path: '/transactions/t1/transfer', body: { isTransfer: true } },
    ])
  })

  it('"Não é transferência" calls PATCH false', async () => {
    const stubbed = stubReview({ transfers: [bankTx('t1')] })
    await openReview()

    await fireEvent.press(await screen.findByText('Não é transferência'))

    await waitFor(() =>
      expect(writes(stubbed)).toEqual([
        { path: '/transactions/t1/transfer', body: { isTransfer: false } },
      ]),
    )
  })

  it('confirms and dismisses a suggested recurrence', async () => {
    const stubbed = stubReview({
      recurrences: [suggestion('r1', 'Netflix'), suggestion('r2', 'Spotify')],
    })
    await openReview()

    expect(await screen.findByText('Netflix')).toBeOnTheScreen()
    await fireEvent.press(screen.getByText('Confirmar'))
    expect(await screen.findByText('Spotify')).toBeOnTheScreen()
    await fireEvent.press(screen.getByText('Descartar'))

    await waitFor(() =>
      expect(writes(stubbed)).toEqual([
        { path: '/recurrences/r1', body: { status: 'CONFIRMED' } },
        { path: '/recurrences/r2/dismiss', body: undefined },
      ]),
    )
  })

  async function chooseCategory(similar: number) {
    const stubbed = stubReview(
      {
        uncategorized: [bankTx('t1', { transferAccount: null }), bankTx('t2')],
      },
      similar,
    )
    await openReview()
    await fireEvent.press(await screen.findByRole('radio', { name: 'Mercado' }))
    await waitFor(() =>
      expect(
        stubbed.calls.some((call) => call.path.endsWith('/t1/similar')),
      ).toBe(true),
    )
    return stubbed
  }

  it('keeps Salvar disabled until a category is chosen', async () => {
    const stubbed = stubReview({ uncategorized: [bankTx('t1')] })
    await openReview()

    expect(await screen.findByLabelText('Salvar')).toBeDisabled()
    await fireEvent.press(await screen.findByRole('radio', { name: 'Mercado' }))
    expect(screen.getByLabelText('Salvar')).toBeEnabled()
    expect(writes(stubbed)).toEqual([])
  })

  it('choosing a category saves it directly without identical ones', async () => {
    const stubbed = await chooseCategory(0)
    await fireEvent.press(screen.getByText('Salvar'))

    expect(await screen.findByText('Texto t2')).toBeOnTheScreen()
    expect(writes(stubbed)).toEqual([
      {
        path: '/transactions/t1/category',
        body: { category: 'Mercado', applyToSimilar: false },
      },
    ])
  })

  it('asks about identical ones and applies to all when confirmed', async () => {
    const stubbed = await chooseCategory(2)
    await fireEvent.press(screen.getByText('Salvar'))

    expect(
      await screen.findByText(/Há outras 2 transações iguais/),
    ).toBeOnTheScreen()
    expect(writes(stubbed)).toEqual([])
    await fireEvent.press(screen.getByText('Confirmar para todas'))

    expect(await screen.findByText('Texto t2')).toBeOnTheScreen()
    expect(writes(stubbed)).toEqual([
      {
        path: '/transactions/t1/category',
        body: { category: 'Mercado', applyToSimilar: true },
      },
    ])
  })

  it('asks about identical ones and saves only this one on request', async () => {
    const stubbed = await chooseCategory(2)
    await fireEvent.press(screen.getByText('Salvar'))
    await fireEvent.press(await screen.findByText('Só nesta'))

    await waitFor(() =>
      expect(writes(stubbed)).toEqual([
        {
          path: '/transactions/t1/category',
          body: { category: 'Mercado', applyToSimilar: false },
        },
      ]),
    )
  })

  it('review later skips without saving', async () => {
    const stubbed = stubReview({ transfers: [bankTx('t1'), bankTx('t2')] })
    await openReview()

    expect(await screen.findByText('Texto t1')).toBeOnTheScreen()
    await fireEvent.press(screen.getByText('Revisar depois'))

    expect(await screen.findByText('Texto t2')).toBeOnTheScreen()
    expect(writes(stubbed)).toEqual([])
  })

  it('shows a message when the queue is done', async () => {
    stubReview({ transfers: [bankTx('t1')] })
    await openReview()

    await fireEvent.press(await screen.findByText('Revisar depois'))

    expect(await screen.findByText('Nada mais para revisar.')).toBeOnTheScreen()
  })

  it('masks reais when values are hidden', async () => {
    await AsyncStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    stubReview({ transfers: [bankTx('t1')] })
    await openReview()

    expect(await screen.findByText(/R\$ •••••/)).toBeOnTheScreen()
    expect(screen.queryByText(/R\$\s?\d/)).not.toBeOnTheScreen()
  })
})
