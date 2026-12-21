import type {
  Payslip,
  PayslipDetailData,
  PayslipLine,
} from '@myfinances/core/http/payslips'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Alert, Linking } from 'react-native'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { PayslipDetailScreen } from './payslip-detail-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'p1' }),
}))

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  restoreFetch()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

function makePayslip(overrides: Partial<Payslip> = {}): Payslip {
  return {
    id: 'p1',
    competence: '2026-10',
    type: 'MONTHLY',
    status: 'RECOGNIZED',
    grossCents: 500_000,
    netCents: 400_000,
    fileName: 'holerite.pdf',
    createdAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  }
}

const earning: PayslipLine = {
  id: 'l1',
  kind: 'EARNING',
  description: 'Salário base',
  reference: '30',
  amountCents: 500_000,
  position: 0,
}
const deduction: PayslipLine = {
  id: 'l2',
  kind: 'DEDUCTION',
  description: 'INSS',
  reference: null,
  amountCents: 100_000,
  position: 1,
}

function makeDetail(
  overrides: Partial<PayslipDetailData> = {},
): PayslipDetailData {
  return {
    payslip: makePayslip(),
    lines: [earning, deduction],
    reconciliation: {
      matched: true,
      transaction: {
        id: 't1',
        date: '2026-10-05',
        amountCents: 400_000,
        description: 'SALARIO',
      },
    },
    ...overrides,
  }
}

function serve(
  detail: PayslipDetailData = makeDetail(),
  extra: (path: string, method: string) => Response | undefined = () =>
    undefined,
) {
  return withFetch((path, _search, method) => {
    const custom = extra(path, method)
    if (custom) return custom
    if (path === '/payslips/p1' && method === 'GET')
      return jsonResponse(200, detail)
    if (path === '/payslips/p1/file')
      return jsonResponse(200, { url: 'https://files.test/p1.pdf' })
    if (path === '/payslips/p1/lines')
      return jsonResponse(200, { payslip: detail.payslip, lines: detail.lines })
    if (path === '/payslips/p1/reprocess')
      return jsonResponse(200, { payslip: detail.payslip, lines: detail.lines })
    if (path === '/payslips/p1' && method === 'DELETE')
      return new Response(null, { status: 204 })
    return jsonResponse(404, { message: 'not found' })
  })
}

function pressAlertButton(alert: jest.SpyInstance, text: string) {
  const buttons = alert.mock.calls[0]?.[2] as
    | { text: string; onPress?: () => void }[]
    | undefined
  buttons?.find((b) => b.text === text)?.onPress?.()
}

describe('PayslipDetailScreen', () => {
  it('shows status, totals, deposit and the read lines', async () => {
    serve()
    await renderWithApi(<PayslipDetailScreen />)

    expect(await screen.findByText('Holerite 10/2026')).toBeOnTheScreen()
    expect(screen.getByText('Mensal')).toBeOnTheScreen()
    expect(screen.getByText('Reconhecido')).toBeOnTheScreen()
    expect(
      screen.getByText('Líquido conferido com o depósito de 05/10/2026'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Bruto')).toBeOnTheScreen()
    expect(screen.getAllByText(/5\.000,00/)).toHaveLength(2)
    expect(screen.getByText('Proventos')).toBeOnTheScreen()
    expect(screen.getByText('Salário base')).toBeOnTheScreen()
    expect(screen.getByText('Descontos')).toBeOnTheScreen()
    expect(screen.getByText('INSS')).toBeOnTheScreen()
    // Read payslips are not editable and cannot be read again.
    expect(screen.queryByText('Salvar valores')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ler de novo' })).toBeNull()
  })

  it('says the deposit was not found', async () => {
    serve(makeDetail({ reconciliation: { matched: false, transaction: null } }))
    await renderWithApi(<PayslipDetailScreen />)

    expect(await screen.findByText('Depósito não encontrado')).toBeOnTheScreen()
  })

  it('hides the deposit and invites manual entry when not recognized', async () => {
    serve(
      makeDetail({
        payslip: makePayslip({
          status: 'UNRECOGNIZED',
          grossCents: null,
          netCents: null,
        }),
        lines: [],
        reconciliation: { matched: false, transaction: null },
      }),
    )
    await renderWithApi(<PayslipDetailScreen />)

    expect(
      await screen.findByText(
        'Ainda não sabemos ler este layout — lance os valores abaixo',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Depósito não encontrado')).toBeNull()
    expect(screen.getByLabelText('Bruto (R$)')).toBeOnTheScreen()
  })

  it('adds and removes lines and saves what payslipLinesToInput builds', async () => {
    const stub = serve(
      makeDetail({
        payslip: makePayslip({ status: 'MANUAL' }),
        lines: [earning, deduction],
      }),
    )
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<PayslipDetailScreen />)

    expect(await screen.findByDisplayValue('Salário base')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Adicionar provento' }),
    )
    await fireEvent.changeText(
      screen.getByLabelText('Descrição do provento 2'),
      'Hora extra',
    )
    await fireEvent.changeText(
      screen.getByLabelText('Valor do provento 2'),
      '100,00',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Remover desconto 1' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Adicionar desconto' }),
    )
    await fireEvent.changeText(
      screen.getByLabelText('Descrição do desconto 1'),
      'Plano de saúde',
    )
    await fireEvent.changeText(
      screen.getByLabelText('Valor do desconto 1'),
      '50,00',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Salvar valores' }),
    )

    await waitFor(() =>
      expect(stub.calls).toContainEqual({
        path: '/payslips/p1/lines',
        body: {
          grossCents: 500_000,
          netCents: 400_000,
          lines: [
            {
              kind: 'EARNING',
              description: 'Salário base',
              reference: '30',
              amountCents: 500_000,
            },
            {
              kind: 'EARNING',
              description: 'Hora extra',
              reference: null,
              amountCents: 10_000,
            },
            {
              kind: 'DEDUCTION',
              description: 'Plano de saúde',
              reference: null,
              amountCents: 5_000,
            },
          ],
        },
      }),
    )
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Holerites', 'Valores salvos'),
    )
  })

  it('does not save with an invalid net or an empty description', async () => {
    const stub = serve(
      makeDetail({
        payslip: makePayslip({ status: 'MANUAL', netCents: null }),
      }),
    )
    await renderWithApi(<PayslipDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Adicionar provento' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Salvar valores' }),
    )

    expect(await screen.findByText('Informe o líquido')).toBeOnTheScreen()
    expect(screen.getByText('Descrição obrigatória')).toBeOnTheScreen()
    expect(stub.calls.map((c) => c.path)).not.toContain('/payslips/p1/lines')
  })

  it('reads again at once when the payslip was not typed by hand', async () => {
    const stub = serve(
      makeDetail({ payslip: makePayslip({ status: 'UNRECOGNIZED' }) }),
    )
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<PayslipDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Ler de novo' }),
    )

    await waitFor(() =>
      expect(stub.calls.map((c) => c.path)).toContain('/payslips/p1/reprocess'),
    )
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Holerites', 'Holerite lido.'),
    )
  })

  it('confirms before replacing lines typed by hand', async () => {
    const stub = serve(
      makeDetail({ payslip: makePayslip({ status: 'MANUAL' }) }),
    )
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<PayslipDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Ler de novo' }),
    )

    expect(alert).toHaveBeenCalledWith(
      'Ler o holerite de novo?',
      'Os valores lançados à mão serão trocados pelos que estão no arquivo.',
      expect.any(Array),
    )
    expect(stub.calls.map((c) => c.path)).not.toContain(
      '/payslips/p1/reprocess',
    )

    pressAlertButton(alert, 'Ler de novo')
    await waitFor(() =>
      expect(stub.calls.map((c) => c.path)).toContain('/payslips/p1/reprocess'),
    )
  })

  it('shows the API message when reading again fails', async () => {
    serve(
      makeDetail({ payslip: makePayslip({ status: 'UNRECOGNIZED' }) }),
      (path) =>
        path === '/payslips/p1/reprocess'
          ? jsonResponse(400, { message: 'Layout de holerite não reconhecido' })
          : undefined,
    )
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    await renderWithApi(<PayslipDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Ler de novo' }),
    )

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Holerites',
        'Layout de holerite não reconhecido',
      ),
    )
  })

  it('opens the stored file by its signed url', async () => {
    serve()
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await renderWithApi(<PayslipDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Baixar PDF' }),
    )

    await waitFor(() =>
      expect(open).toHaveBeenCalledWith('https://files.test/p1.pdf'),
    )
  })

  it.each([
    [
      'holerite.pdf',
      'Baixar PDF',
      'Não foi possível baixar o PDF. Tente novamente.',
    ],
    [
      'holerite-foto.jpg',
      'Baixar imagem',
      'Não foi possível baixar a imagem. Tente novamente.',
    ],
  ])(
    'names the %s download failure after the file kind',
    async (fileName, button, message) => {
      serve(makeDetail({ payslip: makePayslip({ fileName }) }), (path) =>
        path === '/payslips/p1/file' ? jsonResponse(500, {}) : undefined,
      )
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      await renderWithApi(<PayslipDetailScreen />)

      await fireEvent.press(await screen.findByRole('button', { name: button }))

      await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('Holerites', message),
      )
    },
  )

  it('offers the image when the file is a photo', async () => {
    serve(
      makeDetail({ payslip: makePayslip({ fileName: 'holerite-foto.jpg' }) }),
    )
    await renderWithApi(<PayslipDetailScreen />)

    expect(
      await screen.findByRole('button', { name: 'Baixar imagem' }),
    ).toBeOnTheScreen()
  })

  it('deletes only after confirming, goes back and never refetches it', async () => {
    const stub = serve()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const { queryClient } = await renderWithApi(<PayslipDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Excluir' }),
    )

    expect(alert).toHaveBeenCalledWith(
      'Excluir este holerite?',
      'O arquivo e os valores lançados serão removidos. Esta ação não pode ser desfeita.',
      expect.any(Array),
    )
    expect(stub.calls.filter((c) => c.path === '/payslips/p1')).toHaveLength(1)

    pressAlertButton(alert, 'Excluir')
    await waitFor(() => expect(router.back).toHaveBeenCalled())
    // One GET before, one DELETE; no GET of the deleted payslip afterwards.
    expect(stub.calls.filter((c) => c.path === '/payslips/p1')).toHaveLength(2)
    expect(queryClient.getQueryData(['payslip', 'p1'])).toBeUndefined()
    expect(
      screen.queryByText('Não foi possível carregar o holerite.'),
    ).toBeNull()
  })

  it('shows the web message when the payslip does not load', async () => {
    serve(makeDetail(), (path) =>
      path === '/payslips/p1'
        ? jsonResponse(404, { message: 'Holerite não encontrado' })
        : undefined,
    )
    await renderWithApi(<PayslipDetailScreen />)

    const alertText = await screen.findByText(
      'Não foi possível carregar o holerite.',
    )
    expect(alertText).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    ).toBeOnTheScreen()
  })
})
