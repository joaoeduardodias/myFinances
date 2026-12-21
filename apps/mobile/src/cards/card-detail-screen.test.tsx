import type { Bill, CardsResponse } from '@myfinances/core/http/cards'
import { fireEvent, screen } from '@testing-library/react-native'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { CardDetailScreen } from './card-detail-screen'

let mockId = 'c1'
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: mockId }),
}))

beforeEach(() => {
  mockId = 'c1'
})

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const closedBill: Bill = {
  accountId: 'c1',
  closeDate: '2026-01-10',
  dueDate: '2026-01-17',
  amountCents: 50_000,
  paidCents: 50_000,
  remainingCents: 0,
  status: 'CLOSED',
  transactions: [
    {
      date: '2026-01-02',
      amountCents: -50_000,
      isTransfer: false,
      installmentNumber: null,
      totalInstallments: null,
      description: 'Mercado Central',
    },
  ],
}

const openBill: Bill = {
  accountId: 'c1',
  closeDate: '2026-02-10',
  dueDate: '2026-02-17',
  amountCents: 30_000,
  paidCents: 0,
  remainingCents: 30_000,
  status: 'OPEN',
  transactions: [
    {
      date: '2026-01-20',
      amountCents: -30_000,
      isTransfer: false,
      installmentNumber: 2,
      totalInstallments: 6,
      description: 'Geladeira',
    },
  ],
}

const response: CardsResponse = {
  cards: [
    {
      account: {
        id: 'c1',
        name: 'Nubank Ultravioleta',
        number: '1234',
        balanceCents: 0,
        closingDay: 10,
        dueDay: 17,
      },
      bills: [closedBill, openBill],
    },
  ],
  cardsMissingCycle: [],
}

describe('CardDetailScreen', () => {
  it('says when the card does not exist', async () => {
    mockId = 'nope'
    withFetch(() => jsonResponse(200, response))
    await renderWithApi(<CardDetailScreen />)
    expect(await screen.findByText('Cartão não encontrado.')).toBeOnTheScreen()
  })

  it('starts on the open bill with its figures and installments', async () => {
    withFetch(() => jsonResponse(200, response))
    await renderWithApi(<CardDetailScreen />)

    expect(await screen.findByText('Geladeira')).toBeOnTheScreen()
    expect(screen.getByText('20/01/2026 · 2/6')).toBeOnTheScreen()
    expect(screen.getByText('17/02/2026')).toBeOnTheScreen()
    expect(screen.queryByText('Mercado Central')).not.toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: 'Aberta · 17/02' })).toBeChecked()
  })

  it('shows the chips as status and due date and switches the purchases', async () => {
    withFetch(() => jsonResponse(200, response))
    await renderWithApi(<CardDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Fechada · 17/01' }),
    )

    expect(screen.getByText('Mercado Central')).toBeOnTheScreen()
    expect(screen.queryByText('Geladeira')).not.toBeOnTheScreen()
  })

  it('says when a bill has no purchases', async () => {
    withFetch(() =>
      jsonResponse(200, {
        ...response,
        cards: [
          {
            ...response.cards[0],
            bills: [{ ...openBill, transactions: [] }],
          },
        ],
      }),
    )
    await renderWithApi(<CardDetailScreen />)
    expect(
      await screen.findByText('Nenhuma compra nesta fatura.'),
    ).toBeOnTheScreen()
  })

  it('says when the card has no bills', async () => {
    withFetch(() =>
      jsonResponse(200, {
        ...response,
        cards: [{ ...response.cards[0], bills: [] }],
      }),
    )
    await renderWithApi(<CardDetailScreen />)
    expect(await screen.findByText('Nenhuma fatura.')).toBeOnTheScreen()
  })

  it('validates the cycle days in the adjust sheet', async () => {
    withFetch(() => jsonResponse(200, response))
    await renderWithApi(<CardDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Ajustar fechamento/vencimento',
      }),
    )
    const closing = await screen.findByLabelText('Dia de fechamento')
    expect(closing.props.value).toBe('10')
    await fireEvent.changeText(closing, '32')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    expect(
      await screen.findByText('Fechamento: informe um dia de 1 a 31'),
    ).toBeOnTheScreen()
  })

  it('saves the cycle from the sheet and closes it', async () => {
    const stub = withFetch((path) =>
      path === '/cards/c1'
        ? jsonResponse(200, {})
        : jsonResponse(200, response),
    )
    await renderWithApi(<CardDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Ajustar fechamento/vencimento',
      }),
    )
    await fireEvent.changeText(
      await screen.findByLabelText('Dia de fechamento'),
      '5',
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Geladeira')).toBeOnTheScreen()
    expect(stub.calls).toContainEqual({
      path: '/cards/c1',
      body: { closingDay: 5, dueDay: 17 },
    })
    expect(screen.queryByLabelText('Dia de fechamento')).not.toBeOnTheScreen()
  })
})
