import { describe, expect, it } from 'vitest'

import {
  missingText,
  partTargetText,
  reserveReasonText,
  reserveTargetText,
  SCORE_PART_TEXT,
  SPEND_GROUP_LABEL,
  scoreLabel,
  spentCents,
  splitBands,
  variationText,
} from './report-presentation'

describe('scoreLabel', () => {
  it('labels the score by its range', () => {
    expect(scoreLabel(80)).toBe('Boa')
    expect(scoreLabel(79)).toBe('Atenção')
    expect(scoreLabel(50)).toBe('Atenção')
    expect(scoreLabel(49)).toBe('Frágil')
  })
})

describe('score texts', () => {
  it('has a title and target for every part', () => {
    expect(SCORE_PART_TEXT.SURPLUS).toEqual({
      title: 'Sobra',
      target: '20% ou mais da entrada',
    })
    expect(SCORE_PART_TEXT.RESERVE.title).toBe('Reserva')
  })

  it('explains a missing part', () => {
    expect(missingText('NO_LIMITS')).toBe('Sem tetos ativos')
    expect(missingText('NO_INCOME')).toBe('Sem entradas no mês')
    expect(missingText('NO_ESSENTIAL')).toBe(
      'Sem gasto essencial nos últimos 6 meses',
    )
  })
})

describe('splitBands', () => {
  const split = {
    incomeCents: 10_000,
    needsCents: 6_000,
    wantsCents: 2_000,
    futureCents: 1_500,
    unclassifiedCents: 500,
  }

  it('gives each band its share and whether it meets the target', () => {
    expect(splitBands(split)).toEqual([
      {
        key: 'needs',
        label: 'Necessidades',
        share: 0.6,
        target: 'teto 50%',
        withinTarget: false,
      },
      {
        key: 'wants',
        label: 'Desejos',
        share: 0.2,
        target: 'teto 30%',
        withinTarget: true,
      },
      {
        key: 'future',
        label: 'Futuro',
        share: 0.15,
        target: 'mínimo 20%',
        withinTarget: false,
      },
    ])
  })

  it('has no share without income', () => {
    const bands = splitBands({ ...split, incomeCents: 0 })
    expect(
      bands.every((b) => b.share === null && b.withinTarget === null),
    ).toBe(true)
  })
})

describe('variationText', () => {
  it('has no text when the previous month is unknown', () => {
    expect(variationText(1_000, null, '2026-11')).toBeNull()
  })

  it('calls a category without spending last month new', () => {
    expect(variationText(1_000, 0, '2026-11')).toBe('Nova')
  })

  it('calls up to 5% stable', () => {
    expect(variationText(1_050, 1_000, '2026-11')).toBe('Estável')
    expect(variationText(950, 1_000, '2026-11')).toBe('Estável')
  })

  it('shows the change against the previous month', () => {
    expect(variationText(1_060, 1_000, '2026-11')).toBe('+6% vs nov')
    expect(variationText(880, 1_000, '2026-11')).toBe('−12% vs nov')
  })
})

describe('SPEND_GROUP_LABEL', () => {
  it('names every spending group', () => {
    expect(SPEND_GROUP_LABEL).toEqual({
      essential: 'Essencial',
      avoidable: 'Evitável',
      emergency: 'Emergência',
      debt: 'Dívida',
      unclassified: 'Sem classificação',
    })
  })
})

describe('spentCents', () => {
  it('sums the five spending groups, not the invested amount', () => {
    expect(
      spentCents({
        incomeCents: 10_000,
        essentialCents: 4_000,
        avoidableCents: 2_000,
        emergencyCents: 500,
        debtCents: 500,
        unclassifiedCents: 300,
        investedCents: 1_000,
      }),
    ).toBe(7_300)
  })
})

describe('reserveTargetText', () => {
  it.each([
    [1, '1 mês do essencial guardado'],
    [6, '6 meses do essencial guardados'],
    [12, '12 meses do essencial guardados'],
  ])('%s months', (months, text) => {
    expect(reserveTargetText(months)).toBe(text)
  })
})

describe('partTargetText', () => {
  it('uses the reserve target of the report for the reserve part', () => {
    expect(partTargetText('RESERVE', 12)).toBe(
      '12 meses do essencial guardados',
    )
    expect(partTargetText('SURPLUS', 12)).toBe('20% ou mais da entrada')
  })
})

describe('reserveReasonText', () => {
  it.each([
    [
      12,
      ['VARIABLE_INCOME', 'DEPENDENTS'],
      2,
      '12 meses: renda variável e 2 dependentes',
    ],
    [6, ['SALARIED'], 0, '6 meses: salário CLT'],
    [3, ['STABLE_INCOME'], 0, '3 meses: renda estável'],
    [6, ['DEFAULT'], 0, '6 meses: padrão'],
    [8, ['SALARIED', 'DEPENDENTS'], 2, '8 meses: salário CLT e 2 dependentes'],
    [7, ['DEFAULT', 'DEPENDENTS'], 1, '7 meses: padrão e 1 dependente'],
    [
      9,
      ['DEFAULT', 'DEPENDENTS', 'SUPPORTS_FAMILY'],
      2,
      '9 meses: padrão, 2 dependentes e ajuda à família',
    ],
    [7, ['DEFAULT', 'SUPPORTS_FAMILY'], 0, '7 meses: padrão e ajuda à família'],
  ] as const)('%s months for %j', (months, reasons, dependents, text) => {
    expect(reserveReasonText(months, [...reasons], dependents)).toBe(text)
  })
})
