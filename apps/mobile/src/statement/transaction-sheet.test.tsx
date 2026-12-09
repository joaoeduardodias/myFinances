import type { Transaction } from '@myfinances/core/http/transactions'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { MutationObserver } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'

import { HIDE_VALUES_STORAGE_KEY } from '@/components/hide-values'
import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'
import { TransactionSheet } from './transaction-sheet'

beforeEach(async () => {
  await AsyncStorage.clear()
})
afterEach(restoreFetch)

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

const manual = {
  source: 'MANUAL' as const,
  account: { name: 'Carteira', type: 'WALLET' as const },
}

function stub(
  similar = { similar: 0, canSaveRecurrence: false, recurrenceStatus: null },
) {
  return withFetch((path) => {
    if (path.endsWith('/categories')) {
      return jsonResponse(200, { categories: ['Restaurante', 'Mercado'] })
    }
    if (path.endsWith('/similar')) return jsonResponse(200, similar)
    return new Response(null, { status: 204 })
  })
}

async function renderSheet(transaction: Transaction, onClose = jest.fn()) {
  const rendered = await renderWithApi(
    <TransactionSheet transaction={transaction} onClose={onClose} />,
  )
  return { onClose, ...rendered }
}

function writes(stubbed: ReturnType<typeof stub>) {
  // Everything but the two reads the sheet makes on its own.
  return stubbed.calls.filter(
    (call) => !/\/(categories|similar)$/.test(call.path),
  )
}

describe('TransactionSheet', () => {
  it('ignores mutations that are not its own when locking the actions', async () => {
    stub()
    const { queryClient } = await renderSheet(tx())
    await screen.findByLabelText('Descrição')

    await act(async () => {
      new MutationObserver(queryClient, {
        mutationKey: ['unrelated'],
        mutationFn: () => new Promise<void>(() => {}),
      }).mutate()
    })

    expect(
      screen.getByRole('button', { name: 'Marcar como transferência' }),
    ).toBeEnabled()
  })

  it('offers every control but delete on a bank debit', async () => {
    stub()
    await renderSheet(tx())

    expect(await screen.findByLabelText('Descrição')).toBeOnTheScreen()
    expect(screen.getByLabelText('Categoria')).toBeOnTheScreen()
    expect(screen.getByLabelText('Marca')).toBeOnTheScreen()
    expect(screen.getByText('Marcar como transferência')).toBeOnTheScreen()
    expect(screen.queryByText('Apagar lançamento')).not.toBeOnTheScreen()
  })

  it('hides the transfer control on a card purchase', async () => {
    stub()
    await renderSheet(tx({ account: { name: 'Visa', type: 'CREDIT' } }))

    expect(await screen.findByLabelText('Marca')).toBeOnTheScreen()
    expect(screen.queryByText(/transferência/)).not.toBeOnTheScreen()
  })

  it('hides necessity on a credit', async () => {
    stub()
    await renderSheet(tx({ amountCents: 9000 }))

    expect(await screen.findByLabelText('Categoria')).toBeOnTheScreen()
    expect(screen.queryByLabelText('Marca')).not.toBeOnTheScreen()
  })

  it('offers only description and unmarking on a transfer', async () => {
    stub()
    await renderSheet(tx({ isTransfer: true }))

    expect(await screen.findByLabelText('Descrição')).toBeOnTheScreen()
    expect(screen.queryByLabelText('Categoria')).not.toBeOnTheScreen()
    expect(screen.queryByLabelText('Marca')).not.toBeOnTheScreen()
    expect(screen.getByText('Desfazer transferência')).toBeOnTheScreen()
  })

  it('offers delete on a manual entry', async () => {
    stub()
    await renderSheet(tx(manual))

    expect(await screen.findByText('Apagar lançamento')).toBeOnTheScreen()
  })

  it('asks about identical ones before saving', async () => {
    const stubbed = stub({
      similar: 2,
      canSaveRecurrence: false,
      recurrenceStatus: null,
    })
    const { onClose } = await renderSheet(tx())

    const description = await screen.findByLabelText('Descrição')
    await fireEvent.changeText(description, 'Supermercado')
    await fireEvent.press(await screen.findByRole('radio', { name: 'Mercado' }))
    await waitFor(() =>
      expect(stubbed.calls.some((call) => call.path.endsWith('/similar'))).toBe(
        true,
      ),
    )
    await fireEvent.press(screen.getByText('Salvar'))

    expect(
      await screen.findByText(/Há outras 2 transações iguais/),
    ).toBeOnTheScreen()
    expect(writes(stubbed)).toEqual([])
    await fireEvent.press(screen.getByText('Confirmar para todas'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(writes(stubbed)).toEqual([
      {
        path: '/transactions/t1/description',
        body: { description: 'Supermercado', applyToSimilar: true },
      },
      {
        path: '/transactions/t1/category',
        body: { category: 'Mercado', applyToSimilar: true },
      },
    ])
  })

  it('saves only this one when choosing "Só nesta"', async () => {
    const stubbed = stub({
      similar: 1,
      canSaveRecurrence: false,
      recurrenceStatus: null,
    })
    const { onClose } = await renderSheet(tx())

    await fireEvent.changeText(
      await screen.findByLabelText('Descrição'),
      'Supermercado',
    )
    await waitFor(() =>
      expect(stubbed.calls.some((call) => call.path.endsWith('/similar'))).toBe(
        true,
      ),
    )
    await fireEvent.press(screen.getByText('Salvar'))
    expect(
      await screen.findByText(/Há outras 1 transação igual/),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByText('Só nesta'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(writes(stubbed)).toEqual([
      {
        path: '/transactions/t1/description',
        body: { description: 'Supermercado', applyToSimilar: false },
      },
    ])
  })

  it('edits necessity of a debit', async () => {
    const stubbed = stub()
    const { onClose } = await renderSheet(tx())

    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Evitável' }),
    )
    await fireEvent.press(screen.getByText('Salvar'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(writes(stubbed)).toEqual([
      { path: '/transactions/t1/necessity', body: { necessity: 'AVOIDABLE' } },
    ])
  })

  it('saves as recurrence', async () => {
    const stubbed = stub({
      similar: 0,
      canSaveRecurrence: true,
      recurrenceStatus: null,
    })
    const { onClose } = await renderSheet(tx())

    await fireEvent.press(
      await screen.findByRole('checkbox', { name: 'Salvar como recorrente' }),
    )
    await fireEvent.press(screen.getByText('Salvar'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(writes(stubbed)).toEqual([
      { path: '/transactions/t1/recurrence', body: undefined },
    ])
  })

  it('deletes a manual entry after confirming', async () => {
    const stubbed = stub()
    const { onClose } = await renderSheet(tx(manual))

    await fireEvent.press(await screen.findByText('Apagar lançamento'))
    expect(screen.getByText('Apagar este lançamento?')).toBeOnTheScreen()
    expect(writes(stubbed)).toEqual([])
    await fireEvent.press(screen.getByText('Apagar'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(writes(stubbed)).toEqual([
      { path: '/transactions/t1', body: undefined },
    ])
  })

  it('marks a bank debit as transfer', async () => {
    const stubbed = stub()
    const { onClose } = await renderSheet(tx())

    await fireEvent.press(await screen.findByText('Marcar como transferência'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(writes(stubbed)).toEqual([
      { path: '/transactions/t1/transfer', body: { isTransfer: true } },
    ])
  })

  it('closes from the close button', async () => {
    stub()
    const { onClose } = await renderSheet(tx())

    await fireEvent.press(await screen.findByLabelText('Fechar'))

    expect(onClose).toHaveBeenCalled()
  })

  it('masks reais when values are hidden', async () => {
    await AsyncStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    stub()
    await renderSheet(tx())

    expect(await screen.findByText(/R\$ •••••/)).toBeOnTheScreen()
    expect(screen.queryByText(/R\$\s?\d/)).not.toBeOnTheScreen()
  })

  it('shows a field error for an empty description on a manual entry', async () => {
    const stubbed = stub()
    const { onClose } = await renderSheet(tx(manual))

    await fireEvent.changeText(await screen.findByLabelText('Descrição'), '  ')
    await fireEvent.press(screen.getByText('Salvar'))

    expect(await screen.findByText('Descrição obrigatória')).toBeOnTheScreen()
    expect(writes(stubbed)).toEqual([])
    expect(onClose).not.toHaveBeenCalled()
  })

  it('sends an empty description on a bank transaction (restores the bank text)', async () => {
    const stubbed = stub()
    const { onClose } = await renderSheet(tx())

    await fireEvent.changeText(await screen.findByLabelText('Descrição'), '')
    await fireEvent.press(screen.getByText('Salvar'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(writes(stubbed)).toEqual([
      {
        path: '/transactions/t1/description',
        body: { description: '', applyToSimilar: false },
      },
    ])
  })

  it('blocks the other actions while one is pending', async () => {
    let release: (response: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => {
      release = resolve
    })
    const stubbed = withFetch((path) => {
      if (path.endsWith('/categories')) {
        return jsonResponse(200, { categories: ['Restaurante'] })
      }
      if (path.endsWith('/similar')) {
        return jsonResponse(200, {
          similar: 0,
          canSaveRecurrence: false,
          recurrenceStatus: null,
        })
      }
      return pending
    })
    await renderSheet(tx(manual))

    await fireEvent.press(await screen.findByText('Marcar como transferência'))

    await waitFor(() => expect(screen.getByLabelText('Salvar')).toBeDisabled())
    expect(screen.getByLabelText('Apagar lançamento')).toBeDisabled()
    release(new Response(null, { status: 204 }))
    await waitFor(() => expect(writes(stubbed)).toHaveLength(1))
  })
})
