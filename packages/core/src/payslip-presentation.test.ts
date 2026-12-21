import { describe, expect, it } from 'vitest'

import {
  formatCompetence,
  PAYSLIP_STATUS_LABELS,
  payslipDownloadError,
  payslipFileLabel,
  payslipReconciliationLabel,
} from './payslip-presentation'

describe('formatCompetence', () => {
  it('turns YYYY-MM into MM/YYYY', () => {
    expect(formatCompetence('2026-10')).toBe('10/2026')
  })
})

describe('PAYSLIP_STATUS_LABELS', () => {
  it('labels every status in Portuguese', () => {
    expect(PAYSLIP_STATUS_LABELS).toEqual({
      UNRECOGNIZED: 'Não reconhecido',
      RECOGNIZED: 'Reconhecido',
      MANUAL: 'Manual',
    })
  })
})

describe('payslipReconciliationLabel', () => {
  const found = {
    matched: true,
    transaction: {
      id: 't1',
      date: '2026-10-05',
      amountCents: 400_000,
      description: 'SALARIO',
    },
  }

  it('says the net was matched with the deposit date', () => {
    expect(payslipReconciliationLabel('RECOGNIZED', found)).toEqual({
      matched: true,
      text: 'Líquido conferido com o depósito de 05/10/2026',
    })
  })

  it('says the deposit was not found when nothing matched', () => {
    expect(
      payslipReconciliationLabel('MANUAL', {
        matched: false,
        transaction: null,
      }),
    ).toEqual({ matched: false, text: 'Depósito não encontrado' })
  })

  it('shows nothing for an unrecognized payslip', () => {
    expect(payslipReconciliationLabel('UNRECOGNIZED', found)).toBeNull()
  })
})

describe('payslipFileLabel', () => {
  it('offers the image when the file is a png', () => {
    expect(payslipFileLabel('holerite.PNG')).toBe('Baixar imagem')
  })

  it('offers the image for jpeg photos too', () => {
    expect(payslipFileLabel('foto.jpg')).toBe('Baixar imagem')
    expect(payslipFileLabel('foto.jpeg')).toBe('Baixar imagem')
  })

  it('offers the PDF otherwise', () => {
    expect(payslipFileLabel('holerite.pdf')).toBe('Baixar PDF')
  })
})

describe('payslipDownloadError', () => {
  it('names the image when the file is a photo or png', () => {
    expect(payslipDownloadError('foto.jpg')).toBe(
      'Não foi possível baixar a imagem. Tente novamente.',
    )
    expect(payslipDownloadError('print.PNG')).toBe(
      'Não foi possível baixar a imagem. Tente novamente.',
    )
  })

  it('names the PDF otherwise', () => {
    expect(payslipDownloadError('holerite.pdf')).toBe(
      'Não foi possível baixar o PDF. Tente novamente.',
    )
  })
})
