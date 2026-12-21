import type { Recurrence } from '@myfinances/core/http/recurrences'
import type { Account } from '@myfinances/core/http/transactions'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { RecurrenceFormScreen } from './recurrence-form-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(),
}))

const params = useLocalSearchParams as jest.Mock

beforeEach(() => params.mockReturnValue({}))

afterEach(() => {
  restoreFetch()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

function make(overrides: Partial<Recurrence>): Recurrence {
  return {
    id: 'r',
    accountId: null,
    kind: 'MONTHLY',
    description: 'Aluguel',
    direction: 'OUT',
    expectedAmountCents: 100_000,
    dayRule: 'DAY_OF_MONTH',
    dayValue: 5,
    nonBusinessDayPolicy: 'KEEP',
    status: 'CONFIRMED',
    remainingInstallments: null,
    payrollDeduction: false,
    payrollSourceId: null,
    payrollSource: null,
    account: null,
    paidOff: false,
    monthStatus: null,
    linkedCount: 0,
    lastLinkedDate: null,
    loan: null,
    ...overrides,
  }
}

function account(id: string, name: string, type: Account['type']): Account {
  return {
    id,
    type,
    name,
    number: null,
    balanceCents: 0,
    closingDay: null,
    dueDay: null,
    connectorName: null,
  }
}

const accounts = [
  account('nubank', 'Nubank', 'BANK'),
  account('card', 'Cartão Nubank', 'CREDIT'),
]

const salary = make({
  id: 'salary',
  direction: 'IN',
  description: 'Salário',
  expectedAmountCents: 500_000,
  dayRule: 'NTH_BUSINESS_DAY',
  dayValue: 5,
  nonBusinessDayPolicy: 'ANTICIPATE',
})
const bonus = make({
  id: 'bonus',
  direction: 'IN',
  description: 'Extra',
  expectedAmountCents: 10_000,
})

function serve(items: Recurrence[] = [salary, bonus]) {
  return withFetch((path, _search, method) => {
    if (path === '/recurrences' && method === 'GET')
      return jsonResponse(200, { recurrences: items })
    if (path === '/accounts') return jsonResponse(200, { accounts })
    return jsonResponse(200, {})
  })
}

function writes(stub: ReturnType<typeof serve>) {
  return stub.calls.filter(
    (c) => c.path.startsWith('/recurrences') && c.body !== undefined,
  )
}

async function fill(label: string, value: string) {
  await fireEvent.changeText(await screen.findByLabelText(label), value)
}

/** Waits for the save to finish, including the form leaving its submitting state. */
async function saved() {
  await waitFor(() => expect(router.back).toHaveBeenCalled())
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled(),
  )
}

describe('RecurrenceFormScreen', () => {
  it('offers to retry when the recurrences fail to load', async () => {
    const stub = withFetch(() => jsonResponse(500, { message: 'boom' }))
    await renderWithApi(<RecurrenceFormScreen />)

    expect(
      await screen.findByText('Não foi possível carregar os recorrentes.'),
    ).toBeOnTheScreen()
    stub.setHandler((path) =>
      path === '/accounts'
        ? jsonResponse(200, { accounts })
        : jsonResponse(200, { recurrences: [salary] }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    )

    expect(await screen.findByLabelText('Descrição')).toBeOnTheScreen()
  })

  it('creates a monthly recurrence with the same body as the web', async () => {
    const stub = serve()
    await renderWithApi(<RecurrenceFormScreen />)

    await fill('Descrição', 'Internet')
    await fill('Valor (R$)', '99,90')
    await fill('Dia', '10')
    await fireEvent.press(await screen.findByRole('radio', { name: 'Nubank' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    await saved()
    expect(writes(stub)).toEqual([
      {
        path: '/recurrences',
        body: {
          kind: 'MONTHLY',
          accountId: 'nubank',
          description: 'Internet',
          expectedAmountCents: 9990,
          dayRule: 'DAY_OF_MONTH',
          dayValue: 10,
          nonBusinessDayPolicy: 'ANTICIPATE',
          direction: 'OUT',
        },
      },
    ])
  })

  it('does not offer credit cards as the account', async () => {
    serve()
    await renderWithApi(<RecurrenceFormScreen />)

    expect(
      await screen.findByRole('radio', { name: 'Nubank' }),
    ).toBeOnTheScreen()
    expect(
      screen.queryByRole('radio', { name: 'Cartão Nubank' }),
    ).not.toBeOnTheScreen()
  })

  it('shows the schema error for day 0 and sends nothing', async () => {
    const stub = serve()
    await renderWithApi(<RecurrenceFormScreen />)

    await fill('Descrição', 'Internet')
    await fill('Valor (R$)', '99,90')
    await fill('Dia', '0')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    expect(
      await screen.findByText('Informe um dia de 1 a 31'),
    ).toBeOnTheScreen()
    expect(writes(stub)).toEqual([])
    expect(router.back).not.toHaveBeenCalled()
  })

  it('offers payroll deduction only for an outgoing recurrence that is not external', async () => {
    serve()
    await renderWithApi(<RecurrenceFormScreen />)

    expect(await screen.findByRole('switch')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Fora da Pluggy' }))
    expect(screen.queryByRole('switch')).not.toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('radio', { name: 'Mensal' }))
    expect(screen.getByRole('switch')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Entrada' }))
    expect(screen.queryByRole('switch')).not.toBeOnTheScreen()
  })

  it('shows the installments field only for a loan', async () => {
    serve()
    await renderWithApi(<RecurrenceFormScreen />)

    await screen.findByLabelText('Descrição')
    expect(screen.queryByLabelText('Parcelas que faltam')).not.toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Empréstimo' }))
    expect(screen.getByLabelText('Parcelas que faltam')).toBeOnTheScreen()
  })

  it('on payroll hides the account, suggests the main salary and follows its schedule', async () => {
    const stub = serve()
    await renderWithApi(<RecurrenceFormScreen />)

    await fill('Descrição', 'Plano de saúde')
    await fill('Valor (R$)', '200')
    await fireEvent(await screen.findByRole('switch'), 'valueChange', true)

    expect(screen.queryByText('Conta')).not.toBeOnTheScreen()
    expect(screen.queryByLabelText('Dia')).not.toBeOnTheScreen()
    expect(
      await screen.findByRole('radio', { name: 'Salário', checked: true }),
    ).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    await saved()
    expect(writes(stub)).toEqual([
      {
        path: '/recurrences',
        body: {
          kind: 'MONTHLY',
          description: 'Plano de saúde',
          expectedAmountCents: 20_000,
          dayRule: 'NTH_BUSINESS_DAY',
          dayValue: 5,
          nonBusinessDayPolicy: 'ANTICIPATE',
          direction: 'OUT',
          payrollDeduction: true,
          payrollSourceId: 'salary',
        },
      },
    ])
  })

  it('edits sending only the changed fields and keeps the direction locked', async () => {
    params.mockReturnValue({ id: 'rent' })
    const rent = make({ id: 'rent', description: 'Aluguel' })
    const stub = serve([salary, rent])
    await renderWithApi(<RecurrenceFormScreen />)

    expect(await screen.findByDisplayValue('Aluguel')).toBeOnTheScreen()
    expect(screen.getByText('Não muda depois de criado.')).toBeOnTheScreen()
    await fill('Valor (R$)', '1200')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    await saved()
    expect(writes(stub)).toEqual([
      {
        path: '/recurrences/rent',
        body: {
          description: 'Aluguel',
          expectedAmountCents: 120_000,
          dayRule: 'DAY_OF_MONTH',
          dayValue: 5,
          nonBusinessDayPolicy: 'KEEP',
        },
      },
    ])
  })

  it('confirms a suggested recurrence when saving', async () => {
    params.mockReturnValue({ id: 'sug' })
    const stub = serve([
      make({ id: 'sug', status: 'SUGGESTED', description: 'Academia' }),
    ])
    await renderWithApi(<RecurrenceFormScreen />)

    expect(await screen.findByDisplayValue('Academia')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    await saved()
    expect(writes(stub)[0]).toMatchObject({
      path: '/recurrences/sug',
      body: { status: 'CONFIRMED' },
    })
  })

  it('says so when the recurrence to edit does not exist', async () => {
    params.mockReturnValue({ id: 'missing' })
    serve()
    await renderWithApi(<RecurrenceFormScreen />)

    expect(
      await screen.findByText('Recorrente não encontrado.'),
    ).toBeOnTheScreen()
  })

  it('shows the API error and does not send twice while saving', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const stub = withFetch(async (path, _search, method) => {
      if (path === '/recurrences' && method === 'GET')
        return jsonResponse(200, { recurrences: [] })
      if (path === '/accounts') return jsonResponse(200, { accounts })
      await gate
      return jsonResponse(400, { message: 'Dia inválido para o mês.' })
    })
    await renderWithApi(<RecurrenceFormScreen />)

    await fill('Descrição', 'Internet')
    await fill('Valor (R$)', '99,90')
    await fill('Dia', '10')
    const save = screen.getByRole('button', { name: 'Salvar' })
    // The press waits for the submit handler, which waits for the gate.
    const firstPress = fireEvent.press(save)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Salvando…' })).toBeDisabled(),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Salvando…' }))
    await act(async () => release())
    await firstPress

    expect(
      await screen.findByText('Dia inválido para o mês.'),
    ).toBeOnTheScreen()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled(),
    )
    expect(
      stub.calls.filter(
        (c) => c.body !== undefined && c.path === '/recurrences',
      ),
    ).toHaveLength(1)
    expect(router.back).not.toHaveBeenCalled()
  })
})
