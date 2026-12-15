import {
  annualToMonthlyRate,
  compareDebtPayoff,
  formatBRL,
  formatShortMonth,
  todayInSaoPaulo,
} from '@myfinances/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  type Debt,
  type Investment,
  listDebts,
  listInvestments,
} from '@/http/holdings'

import { HoldingsPage } from './holdings'

vi.mock('@/http/holdings', () => ({
  listInvestments: vi.fn(),
  listDebts: vi.fn(),
}))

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

function setup({
  investments = [cdb],
  debts = [house, yearly, car],
}: {
  investments?: Investment[]
  debts?: Debt[]
} = {}) {
  vi.mocked(listInvestments).mockResolvedValue(investments)
  vi.mocked(listDebts).mockResolvedValue(debts)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <HoldingsPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('HoldingsPage', () => {
  it('lists the investments with their total', async () => {
    setup({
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

    const section = await screen.findByRole('region', { name: 'Investimentos' })
    expect(await within(section).findByText('R$ 3.000,00')).toBeInTheDocument()
    const item = within(section).getByRole('listitem', { name: 'CDB Nubank' })
    expect(within(item).getByText('Nubank · NU FINANCEIRA')).toBeInTheDocument()
    expect(
      within(item).getByText('100% do CDI · vence em 03/12/2028'),
    ).toBeInTheDocument()
    expect(within(item).getByText('R$ 2.500,00')).toBeInTheDocument()
    expect(within(item).getByText('aplicado R$ 2.000,00')).toBeInTheDocument()
  })

  it('says when no investment came from Pluggy', async () => {
    setup({ investments: [] })
    expect(
      await screen.findByText('Nenhum investimento chegou pela Pluggy.'),
    ).toBeInTheDocument()
  })

  it('summarizes the debts with total, monthly payments and weighted cost', async () => {
    setup()

    const summary = await screen.findByRole('region', {
      name: 'Resumo das dívidas',
    })
    expect(
      within(summary).getByText(formatBRL(10_000_000 + 300_000 + 6_184_000)),
    ).toBeInTheDocument()
    expect(
      within(summary).getByText(formatBRL(139_947 + 154_600)),
    ).toBeInTheDocument()
    // (0.12 × 100.000 + 0.18 × 3.000) / 103.000 ≈ 12,17% a.a. ≈ 0,96% a.m.
    expect(
      within(summary).getByText('0,96% a.m. (12,17% a.a.)'),
    ).toBeInTheDocument()
    expect(
      within(summary).getByText(
        'Inclui o saldo estimado dos empréstimos lançados à mão.',
      ),
    ).toBeInTheDocument()
  })

  it('shows what each contract has: progress, cost, end and the manual estimate', async () => {
    setup()

    const houseCard = await screen.findByRole('article', {
      name: 'PCVA CONSTRUCAO INDIVIDUAL',
    })
    expect(
      within(houseCard).getByText('Caixa · contratado em set/2021'),
    ).toBeInTheDocument()
    expect(
      within(houseCard).getByText('60 de 360 parcelas'),
    ).toBeInTheDocument()
    expect(
      within(houseCard).getByText('12,00% a.a. (0,95% a.m.)'),
    ).toBeInTheDocument()
    expect(
      within(houseCard).getByText('termina em dez/2051'),
    ).toBeInTheDocument()

    const yearlyCard = screen.getByRole('article', { name: 'Credito Pessoal' })
    expect(
      within(yearlyCard).getByText('Sem parcela mensal'),
    ).toBeInTheDocument()
    expect(
      within(yearlyCard).getByText('2 parcelas atrasadas'),
    ).toBeInTheDocument()

    const carCard = screen.getByRole('article', { name: 'Financiamento Carro' })
    expect(within(carCard).getByText('Lançado à mão')).toBeInTheDocument()
    expect(within(carCard).getByText('Saldo estimado')).toBeInTheDocument()
    expect(within(carCard).getByText('Faltam 40 parcelas')).toBeInTheDocument()
  })

  it('compares paying normally with paying an extra every month', async () => {
    setup()
    const simulator = await screen.findByRole('region', {
      name: 'Simulador de quitação',
    })

    expect(
      within(simulator).getByRole('combobox', { name: 'Contrato' }),
    ).toHaveDisplayValue('PCVA CONSTRUCAO INDIVIDUAL (Caixa)')
    expect(
      within(simulator).queryByRole('option', { name: /Credito Pessoal/ }),
    ).not.toBeInTheDocument()
    await userEvent.type(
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
        `Termina em ${formatShortMonth(expected.normal.endsOn)}`,
      ),
    ).toBeInTheDocument()
    expect(
      within(simulator).getByText(
        `Termina em ${formatShortMonth(expected.faster.endsOn)}`,
      ),
    ).toBeInTheDocument()
    expect(
      within(simulator).getByText(
        `Você paga ${formatBRL(expected.savedInterestCents)} a menos de juros e termina ${expected.monthsSaved} meses antes.`,
      ),
    ).toBeInTheDocument()
  })

  it('asks for the monthly rate of a manual loan', async () => {
    setup()
    const simulator = await screen.findByRole('region', {
      name: 'Simulador de quitação',
    })

    await userEvent.selectOptions(
      within(simulator).getByRole('combobox', { name: 'Contrato' }),
      'd3',
    )
    await userEvent.type(
      within(simulator).getByLabelText('Extra por mês (R$)'),
      '200',
    )

    expect(
      within(simulator).getByText(
        'Informe os juros ao mês: este empréstimo foi lançado à mão.',
      ),
    ).toBeInTheDocument()
    await userEvent.type(
      within(simulator).getByLabelText('Juros ao mês (%)'),
      '1,5',
    )
    expect(within(simulator).getByText(/^Você paga R\$/)).toBeInTheDocument()
  })

  it('warns when the payment does not cover the interest', async () => {
    setup()
    const simulator = await screen.findByRole('region', {
      name: 'Simulador de quitação',
    })

    await userEvent.type(
      within(simulator).getByLabelText('Juros ao mês (%)'),
      '5',
    )
    await userEvent.type(
      within(simulator).getByLabelText('Extra por mês (R$)'),
      '10',
    )

    expect(
      within(simulator).getByText(
        'A parcela não cobre os juros do mês: com esses números o saldo não diminui.',
      ),
    ).toBeInTheDocument()
  })

  it('has nothing to simulate without a monthly contract', async () => {
    setup({ debts: [yearly] })
    const simulator = await screen.findByRole('region', {
      name: 'Simulador de quitação',
    })
    expect(
      within(simulator).getByText(
        'Nenhum contrato com parcela mensal para simular.',
      ),
    ).toBeInTheDocument()
  })

  it('says when there is no debt', async () => {
    setup({ debts: [] })
    expect(
      await screen.findByText(
        'Nenhuma dívida: sem contratos na Pluggy nem empréstimos lançados à mão.',
      ),
    ).toBeInTheDocument()
  })

  it('offers to retry when loading fails', async () => {
    vi.mocked(listInvestments).mockRejectedValue(new Error('boom'))
    vi.mocked(listDebts).mockRejectedValue(new Error('boom'))
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <HoldingsPage />
      </QueryClientProvider>,
    )

    expect(
      await screen.findByText('Não foi possível carregar os investimentos.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Não foi possível carregar as dívidas.'),
    ).toBeInTheDocument()
    vi.mocked(listDebts).mockResolvedValue([])
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Tentar novamente' })[1],
    )
    expect(await screen.findByText(/Nenhuma dívida/)).toBeInTheDocument()
  })
})
