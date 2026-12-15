import {
  annualToMonthlyRate,
  compareDebtPayoff,
  formatBRL,
  formatShortMonth,
  todayInSaoPaulo,
} from '@myfinances/core'
import type { Debt, Investment } from '@myfinances/core/http/holdings'
import { fireEvent, screen, within } from '@testing-library/react-native'
import { router } from 'expo-router'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { HoldingsScreen } from './holdings-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const cdb: Investment = {
  id: 'i1',
  name: 'CDB Nubank',
  institution: 'Nubank',
  issuer: 'NU FINANCEIRA',
  subtype: 'CDB',
  balanceCents: 250_000,
  investedCents: 200_000,
  rateLabel: '100% do CDI',
  dueDate: '2028-12-03',
}

const house: Debt = {
  id: 'd1',
  source: 'PLUGGY',
  name: 'PCVA CONSTRUCAO INDIVIDUAL',
  institution: 'Caixa',
  balanceCents: 10_000_000,
  balanceEstimated: false,
  annualRate: 0.12,
  monthlyPaymentCents: 139_947,
  paidInstallments: 60,
  totalInstallments: 360,
  remainingInstallments: 300,
  endsOn: '2051-12',
  contractedOn: '2021-09',
  overdueInstallments: 0,
  payrollDeduction: false,
}

const yearly: Debt = {
  ...house,
  id: 'd2',
  name: 'Credito Pessoal',
  institution: 'Nubank',
  balanceCents: 300_000,
  annualRate: 0.18,
  monthlyPaymentCents: null,
  paidInstallments: null,
  totalInstallments: null,
  remainingInstallments: null,
  endsOn: '2029-08',
  contractedOn: '2025-03',
  overdueInstallments: 2,
  payrollDeduction: false,
}

const car: Debt = {
  id: 'd3',
  source: 'MANUAL',
  name: 'Financiamento Carro',
  institution: null,
  balanceCents: 6_184_000,
  balanceEstimated: true,
  annualRate: null,
  monthlyPaymentCents: 154_600,
  paidInstallments: null,
  totalInstallments: null,
  remainingInstallments: 40,
  endsOn: '2030-02',
  contractedOn: null,
  overdueInstallments: null,
  payrollDeduction: false,
}

function stub({
  investments = [cdb],
  debts = [house, yearly, car],
}: {
  investments?: Investment[]
  debts?: Debt[]
} = {}) {
  withFetch((path) => {
    if (path === '/investments') return jsonResponse(200, { investments })
    if (path === '/debts') return jsonResponse(200, { debts })
    return jsonResponse(404, { message: 'not stubbed' })
  })
}

describe('HoldingsScreen', () => {
  it('lists the investments with their total', async () => {
    stub({
      investments: [
        cdb,
        {
          ...cdb,
          id: 'i2',
          name: 'CDB 2',
          balanceCents: 50_000,
          investedCents: null,
          rateLabel: null,
          dueDate: null,
        },
      ],
    })
    await renderWithApi(<HoldingsScreen />)

    const section = await screen.findByLabelText('Investimentos')
    expect(await within(section).findByText('R$ 3.000,00')).toBeOnTheScreen()
    const item = within(section).getByLabelText('CDB Nubank')
    expect(within(item).getByText('Nubank · NU FINANCEIRA')).toBeOnTheScreen()
    expect(
      within(item).getByText('100% do CDI · vence em 03/12/2028'),
    ).toBeOnTheScreen()
    expect(within(item).getByText('aplicado R$ 2.000,00')).toBeOnTheScreen()
  })

  it('says when no investment came from Pluggy', async () => {
    stub({ investments: [] })
    await renderWithApi(<HoldingsScreen />)
    expect(
      await screen.findByText('Nenhum investimento chegou pela Pluggy.'),
    ).toBeOnTheScreen()
  })

  it('summarizes the debts and shows each contract', async () => {
    stub()
    await renderWithApi(<HoldingsScreen />)

    const summary = await screen.findByLabelText('Resumo das dívidas')
    expect(
      within(summary).getByText(formatBRL(10_000_000 + 300_000 + 6_184_000)),
    ).toBeOnTheScreen()
    expect(
      within(summary).getByText(formatBRL(139_947 + 154_600)),
    ).toBeOnTheScreen()
    expect(
      within(summary).getByText('0,96% a.m. (12,17% a.a.)'),
    ).toBeOnTheScreen()

    const houseCard = screen.getByLabelText(
      'Contrato PCVA CONSTRUCAO INDIVIDUAL',
    )
    expect(
      within(houseCard).getByText('Caixa · contratado em set/2021'),
    ).toBeOnTheScreen()
    expect(within(houseCard).getByText('60 de 360 parcelas')).toBeOnTheScreen()
    expect(within(houseCard).getByText('termina em dez/2051')).toBeOnTheScreen()
    const yearlyCard = screen.getByLabelText('Contrato Credito Pessoal')
    expect(within(yearlyCard).getByText('Sem parcela mensal')).toBeOnTheScreen()
    expect(
      within(yearlyCard).getByText('2 parcelas atrasadas'),
    ).toBeOnTheScreen()
    const carCard = screen.getByLabelText('Contrato Financiamento Carro')
    expect(within(carCard).getByText('Lançado à mão')).toBeOnTheScreen()
    expect(within(carCard).getByText('Saldo estimado')).toBeOnTheScreen()
    expect(within(carCard).getByText('Faltam 40 parcelas')).toBeOnTheScreen()
  })

  it('compares paying normally with paying an extra every month', async () => {
    stub()
    await renderWithApi(<HoldingsScreen />)
    const simulator = await screen.findByLabelText('Simulador de quitação')

    expect(
      within(simulator).getByRole('radio', {
        name: 'PCVA CONSTRUCAO INDIVIDUAL (Caixa)',
      }),
    ).toBeChecked()
    expect(
      within(simulator).queryByRole('radio', { name: /Credito Pessoal/ }),
    ).not.toBeOnTheScreen()
    await fireEvent.changeText(
      within(simulator).getByLabelText('Extra por mês (R$)'),
      '500',
    )

    const expected = compareDebtPayoff({
      balanceCents: 10_000_000,
      monthlyRate: annualToMonthlyRate(0.12),
      paymentCents: 139_947,
      extraCents: 50_000,
      thisMonth: todayInSaoPaulo().slice(0, 7),
    })
    if (expected.kind !== 'ok') throw new Error(expected.kind)
    expect(
      within(simulator).getByText(
        `Termina em ${formatShortMonth(expected.faster.endsOn)}`,
      ),
    ).toBeOnTheScreen()
    expect(
      within(simulator).getByText(
        `Você paga ${formatBRL(expected.savedInterestCents)} a menos de juros e termina ${expected.monthsSaved} meses antes.`,
      ),
    ).toBeOnTheScreen()
  })

  it('asks for the monthly rate of a manual loan', async () => {
    stub()
    await renderWithApi(<HoldingsScreen />)
    const simulator = await screen.findByLabelText('Simulador de quitação')

    await fireEvent.press(
      within(simulator).getByRole('radio', { name: 'Financiamento Carro' }),
    )
    await fireEvent.changeText(
      within(simulator).getByLabelText('Extra por mês (R$)'),
      '200',
    )

    expect(
      within(simulator).getByText(
        'Informe os juros ao mês: este empréstimo foi lançado à mão.',
      ),
    ).toBeOnTheScreen()
    await fireEvent.changeText(
      within(simulator).getByLabelText('Juros ao mês (%)'),
      '1,5',
    )
    expect(within(simulator).getByText(/^Você paga R\$/)).toBeOnTheScreen()
  })

  it('warns when the payment does not cover the interest', async () => {
    stub()
    await renderWithApi(<HoldingsScreen />)
    const simulator = await screen.findByLabelText('Simulador de quitação')

    await fireEvent.changeText(
      within(simulator).getByLabelText('Juros ao mês (%)'),
      '5',
    )
    await fireEvent.changeText(
      within(simulator).getByLabelText('Extra por mês (R$)'),
      '10',
    )

    expect(
      within(simulator).getByText(
        'A parcela não cobre os juros do mês: com esses números o saldo não diminui.',
      ),
    ).toBeOnTheScreen()
  })

  it('has nothing to simulate without a monthly contract', async () => {
    stub({ debts: [yearly] })
    await renderWithApi(<HoldingsScreen />)
    expect(
      await screen.findByText(
        'Nenhum contrato com parcela mensal para simular.',
      ),
    ).toBeOnTheScreen()
  })

  it('says when there is no debt', async () => {
    stub({ debts: [] })
    await renderWithApi(<HoldingsScreen />)
    expect(
      await screen.findByText(
        'Nenhuma dívida: sem contratos na Pluggy nem empréstimos lançados à mão.',
      ),
    ).toBeOnTheScreen()
  })

  it('offers to retry when loading fails', async () => {
    let fail = true
    withFetch((path) => {
      if (fail) return jsonResponse(500, { message: 'boom' })
      if (path === '/investments') return jsonResponse(200, { investments: [] })
      return jsonResponse(200, { debts: [] })
    })
    await renderWithApi(<HoldingsScreen />)

    expect(
      await screen.findByText('Não foi possível carregar os investimentos.'),
    ).toBeOnTheScreen()
    expect(
      await screen.findByText('Não foi possível carregar as dívidas.'),
    ).toBeOnTheScreen()
    fail = false
    await fireEvent.press(
      screen.getAllByRole('button', { name: 'Tentar novamente' })[1],
    )
    expect(await screen.findByText(/^Nenhuma dívida/)).toBeOnTheScreen()
  })

  it('goes back', async () => {
    stub()
    await renderWithApi(<HoldingsScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Voltar' }))
    expect(router.back).toHaveBeenCalled()
  })
})
