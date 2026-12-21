import type { Payslip } from '@myfinances/core/http/payslips'
import { fireEvent, screen } from '@testing-library/react-native'
import { router } from 'expo-router'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { PayslipsScreen } from './payslips-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

function payslip(overrides: Partial<Payslip>): Payslip {
  return {
    id: 'p1',
    competence: '2026-10',
    type: 'MONTHLY',
    status: 'RECOGNIZED',
    grossCents: 500_000,
    netCents: 412_345,
    fileName: 'holerite.pdf',
    createdAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  }
}

describe('PayslipsScreen', () => {
  it('shows a loading indicator while the payslips load', async () => {
    withFetch(() => new Promise<Response>(() => {}))
    await renderWithApi(<PayslipsScreen />)
    expect(screen.getByLabelText('Carregando')).toBeOnTheScreen()
  })

  it('offers to retry when the request fails', async () => {
    const stub = withFetch(() => jsonResponse(500, { message: 'boom' }))
    await renderWithApi(<PayslipsScreen />)

    expect(
      await screen.findByText('Não foi possível carregar os holerites.'),
    ).toBeOnTheScreen()
    stub.setHandler(() => jsonResponse(200, { payslips: [payslip({})] }))
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    )

    expect(await screen.findByText('10/2026')).toBeOnTheScreen()
  })

  it('shows an empty state', async () => {
    withFetch(() => jsonResponse(200, { payslips: [] }))
    await renderWithApi(<PayslipsScreen />)
    expect(
      await screen.findByText('Nenhum holerite enviado ainda.'),
    ).toBeOnTheScreen()
  })

  it('lists the newest competence first with type, status and net', async () => {
    withFetch(() =>
      jsonResponse(200, {
        payslips: [
          payslip({ id: 'old', competence: '2026-08', type: 'ADVANCE' }),
          payslip({
            id: 'new',
            competence: '2026-10',
            status: 'UNRECOGNIZED',
            netCents: null,
          }),
        ],
      }),
    )
    await renderWithApi(<PayslipsScreen />)

    const items = await screen.findAllByRole('button', { name: /^Holerite / })
    expect(items.map((item) => item.props.accessibilityLabel)).toEqual([
      'Holerite 10/2026',
      'Holerite 08/2026',
    ])
    expect(screen.getByText('Não reconhecido')).toBeOnTheScreen()
    expect(screen.getByText('Adiantamento')).toBeOnTheScreen()
    expect(screen.getByText('R$ 4.123,45')).toBeOnTheScreen()
    expect(screen.getByText('—')).toBeOnTheScreen()
  })

  it('opens the payslip detail when an item is pressed', async () => {
    withFetch(() => jsonResponse(200, { payslips: [payslip({ id: 'p9' })] }))
    await renderWithApi(<PayslipsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Holerite 10/2026' }),
    )

    expect(router.push).toHaveBeenCalledWith('/payslip/p9')
  })

  it('opens the upload sheet', async () => {
    withFetch(() => jsonResponse(200, { payslips: [] }))
    await renderWithApi(<PayslipsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Enviar holerite' }),
    )

    expect(await screen.findByText('Tirar foto')).toBeOnTheScreen()
  })
})
