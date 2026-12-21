import type { Bill, CardsResponse } from '@myfinances/core/http/cards'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { CardsScreen } from './cards-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const openBill: Bill = {
  accountId: 'c1',
  closeDate: '2026-12-10',
  dueDate: '2026-12-17',
  amountCents: 123_456,
  paidCents: 0,
  remainingCents: 123_456,
  status: 'OPEN',
  transactions: [],
}

const withCycle: CardsResponse = {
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
      bills: [openBill],
    },
  ],
  cardsMissingCycle: [],
}

describe('CardsScreen', () => {
  it('shows a loading indicator while the cards load', async () => {
    withFetch(() => new Promise<Response>(() => {}))
    await renderWithApi(<CardsScreen />)
    expect(screen.getByLabelText('Carregando')).toBeOnTheScreen()
  })

  it('offers to retry when the request fails', async () => {
    const stub = withFetch(() => jsonResponse(500, { message: 'boom' }))
    await renderWithApi(<CardsScreen />)

    expect(
      await screen.findByText('Não foi possível carregar os cartões.'),
    ).toBeOnTheScreen()
    stub.setHandler(() => jsonResponse(200, withCycle))
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    )

    expect(await screen.findByText('Nubank Ultravioleta')).toBeOnTheScreen()
  })

  it('opens the card detail when a card with its cycle is pressed', async () => {
    withFetch(() => jsonResponse(200, withCycle))
    await renderWithApi(<CardsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Nubank Ultravioleta' }),
    )

    expect(router.push).toHaveBeenCalledWith('/card/c1')
  })

  it('shows the card face with the open bill', async () => {
    withFetch(() => jsonResponse(200, withCycle))
    await renderWithApi(<CardsScreen />)

    expect(await screen.findByText('Fatura aberta')).toBeOnTheScreen()
    expect(screen.getByText('R$ 1.234,56')).toBeOnTheScreen()
    expect(screen.getByText('Fecha 10 · vence 17')).toBeOnTheScreen()
  })

  it('asks for the cycle days of a card without them and saves them', async () => {
    const stub = withFetch((path) => {
      if (path === '/cards/c2') return jsonResponse(200, {})
      return jsonResponse(200, {
        cards: [],
        cardsMissingCycle: [{ id: 'c2', name: 'Cartão Caixa' }],
      })
    })
    await renderWithApi(<CardsScreen />)

    expect(await screen.findByText('Cartão Caixa')).toBeOnTheScreen()
    expect(
      screen.getByText(
        'Informe os dias de fechamento e vencimento para ver as faturas.',
      ),
    ).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText('Dia de fechamento'), '5')
    await fireEvent.changeText(screen.getByLabelText('Dia de vencimento'), '12')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/cards/c2',
        body: { closingDay: 5, dueDay: 12 },
      }),
    )
  })

  it('shows an empty state when there is no credit card', async () => {
    withFetch(() => jsonResponse(200, { cards: [], cardsMissingCycle: [] }))
    await renderWithApi(<CardsScreen />)
    expect(
      await screen.findByText('Nenhum cartão de crédito encontrado.'),
    ).toBeOnTheScreen()
  })
})
