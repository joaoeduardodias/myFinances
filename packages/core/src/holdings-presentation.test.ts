import { describe, expect, it } from 'vitest'

import {
  annualRateText,
  debtOptionLabel,
  debtOriginText,
  debtProgressText,
  investmentDetailsText,
  investmentOriginText,
  monthsSavedText,
  overdueText,
  simulationProblem,
  summaryCostText,
} from './holdings-presentation'
import type { Debt, Investment } from './http/holdings'

const debt: Debt = {
  id: 'd1',
  source: 'PLUGGY',
  name: 'Habitacional',
  institution: 'Caixa',
  balanceCents: 1,
  balanceEstimated: false,
  annualRate: 0.12,
  monthlyPaymentCents: 1,
  paidInstallments: 60,
  totalInstallments: 360,
  remainingInstallments: 300,
  endsOn: '2051-12',
  contractedOn: '2021-09',
  overdueInstallments: 0,
  payrollDeduction: false,
}

const investment: Investment = {
  id: 'i1',
  name: 'CDB',
  institution: 'Nubank',
  issuer: 'NU FINANCEIRA',
  subtype: 'CDB',
  balanceCents: 1,
  investedCents: 1,
  rateLabel: '100% do CDI',
  dueDate: '2028-12-03',
}

describe('holdings presentation', () => {
  it('describes where an investment comes from and its terms', () => {
    expect(investmentOriginText(investment)).toBe('Nubank · NU FINANCEIRA')
    expect(investmentDetailsText(investment)).toBe(
      '100% do CDI · vence em 03/12/2028',
    )
    expect(
      investmentOriginText({ ...investment, institution: null, issuer: null }),
    ).toBeNull()
    expect(
      investmentDetailsText({ ...investment, rateLabel: null, dueDate: null }),
    ).toBeNull()
  })

  it('describes the debt origin and progress', () => {
    expect(debtOriginText(debt)).toBe('Caixa · contratado em set/2021')
    expect(
      debtOriginText({ ...debt, institution: null, contractedOn: null }),
    ).toBeNull()
    expect(debtProgressText(debt)).toBe('60 de 360 parcelas')
    expect(
      debtProgressText({
        ...debt,
        paidInstallments: null,
        remainingInstallments: 1,
      }),
    ).toBe('Falta 1 parcela')
    expect(
      debtProgressText({
        ...debt,
        paidInstallments: null,
        remainingInstallments: 40,
      }),
    ).toBe('Faltam 40 parcelas')
    expect(
      debtProgressText({
        ...debt,
        paidInstallments: null,
        remainingInstallments: null,
      }),
    ).toBeNull()
  })

  it('names the contract option with its bank', () => {
    expect(debtOptionLabel(debt)).toBe('Habitacional (Caixa)')
    expect(debtOptionLabel({ ...debt, institution: null })).toBe('Habitacional')
  })

  it('shows rates yearly and monthly', () => {
    expect(annualRateText(0.12)).toBe('12,00% a.a. (0,95% a.m.)')
    expect(summaryCostText({ annualRate: 0.12, monthlyRate: 0.0095 })).toBe(
      '0,95% a.m. (12,00% a.a.)',
    )
    expect(summaryCostText({ annualRate: null, monthlyRate: null })).toBe(
      'Sem CET informado',
    )
  })

  it('counts overdue installments and months saved', () => {
    expect(overdueText(0)).toBeNull()
    expect(overdueText(null)).toBeNull()
    expect(overdueText(1)).toBe('1 parcela atrasada')
    expect(overdueText(2)).toBe('2 parcelas atrasadas')
    expect(monthsSavedText(1)).toBe('1 mês')
    expect(monthsSavedText(3)).toBe('3 meses')
  })

  it('explains why the simulation has no result', () => {
    expect(simulationProblem({ kind: 'invalid-extra' }, '')).toEqual({
      tone: 'hint',
      text: 'Digite quanto pagaria a mais por mês para comparar.',
    })
    expect(simulationProblem({ kind: 'invalid-extra' }, 'abc')).toEqual({
      tone: 'error',
      text: 'Valor inválido: use um valor como 300,00.',
    })
    expect(simulationProblem({ kind: 'invalid-rate' }, '1')).toEqual({
      tone: 'error',
      text: 'Juros inválidos: use um número como 1,5.',
    })
    expect(simulationProblem({ kind: 'missing-rate' }, '1')).toEqual({
      tone: 'error',
      text: 'Informe os juros ao mês: este empréstimo foi lançado à mão.',
    })
    expect(simulationProblem({ kind: 'payment-below-interest' }, '1')).toEqual({
      tone: 'error',
      text: 'A parcela não cobre os juros do mês: com esses números o saldo não diminui.',
    })
  })
})
