import { describe, expect, it } from 'vitest'

import {
  adviceStyleLabel,
  familyLabel,
  goalLabel,
  purchaseDecisionText,
  purchaseNowText,
  purchaseWaitText,
  sameGoal,
} from './advisor-presentation'
import type { PurchaseSimulation } from './http/advisor'

const base = {
  paymentMethod: 'CARD',
  installments: 10,
  totalCents: 320_000,
  decision: 'PENDING',
  alertActive: false,
  recurrenceId: null,
  result: { installmentCents: 32_000 },
} as unknown as PurchaseSimulation

describe('advisor presentation', () => {
  it('goalLabel describes both goal kinds', () => {
    expect(
      goalLabel({
        kind: 'CATEGORY',
        category: 'Delivery',
        targetCents: 30_000,
      }),
    ).toMatch(/^Delivery até R\$\s300,00 por mês$/)
    expect(goalLabel({ kind: 'SAVINGS', targetPercent: 20 })).toBe(
      'Guardar 20% da renda',
    )
  })

  it('sameGoal compares kind and target', () => {
    expect(
      sameGoal(
        { kind: 'SAVINGS', targetPercent: 20 },
        { kind: 'SAVINGS', targetPercent: 20 },
      ),
    ).toBe(true)
    expect(
      sameGoal(
        { kind: 'SAVINGS', targetPercent: 20 },
        { kind: 'SAVINGS', targetPercent: 25 },
      ),
    ).toBe(false)
  })

  it.each([
    [{ household: null, dependentsCount: null }, 'Família: não informada'],
    [{ household: 'ALONE', dependentsCount: 0 }, 'Mora sozinho(a)'],
    [{ household: 'ALONE', dependentsCount: null }, 'Mora sozinho(a)'],
    [
      { household: 'PARTNER_SHARED_BILLS', dependentsCount: 1 },
      'Casado(a), 1 dependente',
    ],
    [
      { household: 'SUPPORTS_FAMILY', dependentsCount: 2 },
      'Ajuda a família, 2 dependentes',
    ],
  ] as const)('familyLabel(%o)', (profile, text) => {
    expect(familyLabel(profile)).toBe(text)
  })

  it.each([
    [null, 'Com a sobra atual não dá para juntar.'],
    [{ months: 0, month: '2026-12' }, 'Já cabe no "Quanto posso gastar".'],
    [
      { months: 1, month: '2027-01' },
      'Juntando a sobra típica, dá em 1 mês (janeiro de 2027).',
    ],
    [
      { months: 4, month: '2027-04' },
      'Juntando a sobra típica, dá em 4 meses (abril de 2027).',
    ],
  ])('purchaseWaitText(%o)', (wait, text) => {
    expect(purchaseWaitText(wait)).toBe(text)
  })

  it('purchaseNowText shows installments or the cash price', () => {
    expect(purchaseNowText(base)).toMatch(/^10x de R\$\s320,00$/)
    expect(purchaseNowText({ ...base, paymentMethod: 'CASH' })).toMatch(
      /^À vista: R\$\s3\.200,00$/,
    )
  })

  it('purchaseDecisionText tells what was registered', () => {
    expect(purchaseDecisionText(base)).toBeNull()
    expect(purchaseDecisionText({ ...base, alertActive: true })).toBe(
      'O alerta avisa quando der para comprar.',
    )
    expect(purchaseDecisionText({ ...base, decision: 'BOUGHT' })).toBe(
      'Compra registrada.',
    )
    expect(
      purchaseDecisionText({ ...base, decision: 'BOUGHT', recurrenceId: 'r1' }),
    ).toBe('Compra registrada. Recorrente de 10 parcelas criado.')
  })
})

describe('adviceStyleLabel', () => {
  it('names the chosen style', () => {
    expect(adviceStyleLabel('DIRECT')).toBe('Estilo: direto')
    expect(adviceStyleLabel('EDUCATIONAL')).toBe('Estilo: educativo')
  })
})
