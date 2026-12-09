import { formatBrDate, todayInSaoPaulo } from '@myfinances/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'
import { ManualTransactionSheet } from './manual-transaction-sheet'

beforeEach(async () => {
  await AsyncStorage.clear()
})
afterEach(restoreFetch)

function stub(
  onCreate: () => Response | Promise<Response> = () =>
    new Response(null, { status: 204 }),
) {
  return withFetch((path) => {
    if (path.endsWith('/categories')) {
      return jsonResponse(200, { categories: ['Mercado', 'Lazer'] })
    }
    return onCreate()
  })
}

function creates(stubbed: ReturnType<typeof stub>) {
  return stubbed.calls.filter((call) => call.path.endsWith('/transactions'))
}

async function renderSheet() {
  const onClose = jest.fn()
  const rendered = await renderWithApi(
    <ManualTransactionSheet visible onClose={onClose} />,
  )
  return { onClose, ...rendered }
}

describe('ManualTransactionSheet', () => {
  it('creates and refreshes the list', async () => {
    const stubbed = stub()
    const { onClose, queryClient } = await renderSheet()
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries')

    await fireEvent.changeText(screen.getByLabelText('Valor (R$)'), '12,50')
    await fireEvent.changeText(screen.getByLabelText('Descrição'), ' Feira ')
    await fireEvent.press(await screen.findByRole('radio', { name: 'Mercado' }))
    await fireEvent.press(screen.getByText('Lançar saída'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(creates(stubbed)).toEqual([
      {
        path: '/transactions',
        body: {
          date: todayInSaoPaulo(),
          description: 'Feira',
          amountCents: -1250,
          category: 'Mercado',
        },
      },
    ])
    const keys = invalidate.mock.calls.map((call) => call[0]?.queryKey?.[0])
    expect(keys).toEqual(
      expect.arrayContaining(['transactions', 'dashboard', 'accounts']),
    )
  })

  it('sends an income as a positive amount', async () => {
    const stubbed = stub()
    const { onClose } = await renderSheet()

    await fireEvent.press(screen.getByRole('radio', { name: 'Entrada' }))
    await fireEvent.changeText(screen.getByLabelText('Valor (R$)'), '1.000')
    await fireEvent.changeText(screen.getByLabelText('Descrição'), 'Venda')
    await fireEvent.press(screen.getByText('Lançar entrada'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(creates(stubbed)[0]?.body).toMatchObject({ amountCents: 100000 })
  })

  it('shows field errors', async () => {
    const stubbed = stub()
    await renderSheet()

    await fireEvent.changeText(screen.getByLabelText('Data'), '')
    await fireEvent.press(screen.getByText('Lançar saída'))

    expect(await screen.findByText('Informe a data')).toBeOnTheScreen()
    expect(screen.getByText('Descrição obrigatória')).toBeOnTheScreen()
    expect(screen.getByText('Informe um valor válido')).toBeOnTheScreen()
    expect(creates(stubbed)).toEqual([])
  })

  it('disables the button while saving', async () => {
    let release: (response: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => {
      release = resolve
    })
    const stubbed = stub(() => pending)
    await renderSheet()

    await fireEvent.changeText(screen.getByLabelText('Valor (R$)'), '5')
    await fireEvent.changeText(screen.getByLabelText('Descrição'), 'Café')
    await fireEvent.press(screen.getByText('Lançar saída'))

    const saving = await screen.findByLabelText('Lançando…')
    expect(saving).toBeDisabled()
    await fireEvent.press(saving)
    release(new Response(null, { status: 204 }))
    await waitFor(() => expect(creates(stubbed)).toHaveLength(1))
  })

  it('shows the API error and keeps the sheet open', async () => {
    stub(() => jsonResponse(400, { message: 'Valor inválido' }))
    const { onClose } = await renderSheet()

    await fireEvent.changeText(screen.getByLabelText('Valor (R$)'), '5')
    await fireEvent.changeText(screen.getByLabelText('Descrição'), 'Café')
    await fireEvent.press(screen.getByText('Lançar saída'))

    expect(await screen.findByRole('alert')).toBeOnTheScreen()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows today as dd/mm/aaaa and sends the typed date as ISO', async () => {
    const stubbed = stub()
    const { onClose } = await renderSheet()

    expect(screen.getByLabelText('Data').props.value).toBe(
      formatBrDate(todayInSaoPaulo()),
    )
    await fireEvent.changeText(screen.getByLabelText('Valor (R$)'), '5')
    await fireEvent.changeText(screen.getByLabelText('Descrição'), 'Café')
    await fireEvent.changeText(screen.getByLabelText('Data'), '10/12/2026')
    await fireEvent.press(screen.getByText('Lançar saída'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(creates(stubbed)[0]?.body).toMatchObject({ date: '2026-12-10' })
  })

  it.each(['2026-12-10', '31/02/2026'])(
    'rejects the date "%s" before calling the API',
    async (date) => {
      const stubbed = stub()
      await renderSheet()

      await fireEvent.changeText(screen.getByLabelText('Valor (R$)'), '5')
      await fireEvent.changeText(screen.getByLabelText('Descrição'), 'Café')
      await fireEvent.changeText(screen.getByLabelText('Data'), date)
      await fireEvent.press(screen.getByText('Lançar saída'))

      expect(
        await screen.findByText('Informe uma data válida'),
      ).toBeOnTheScreen()
      expect(creates(stubbed)).toEqual([])
    },
  )
})
