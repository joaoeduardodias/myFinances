import { formatDate } from './format'
import type { PayslipDetailData, PayslipStatus } from './http/payslips'

/** '2026-10' as '10/2026'. */
export function formatCompetence(competence: string): string {
  const [year, month] = competence.split('-')
  return `${month}/${year}`
}

export const PAYSLIP_STATUS_LABELS: Record<PayslipStatus, string> = {
  UNRECOGNIZED: 'Não reconhecido',
  RECOGNIZED: 'Reconhecido',
  MANUAL: 'Manual',
}

/** The net-vs-deposit badge text; null when the payslip was not read. */
export function payslipReconciliationLabel(
  status: PayslipStatus,
  reconciliation: PayslipDetailData['reconciliation'],
): { matched: boolean; text: string } | null {
  if (status === 'UNRECOGNIZED') return null
  if (reconciliation.matched && reconciliation.transaction) {
    return {
      matched: true,
      text: `Líquido conferido com o depósito de ${formatDate(reconciliation.transaction.date)}`,
    }
  }
  return { matched: false, text: 'Depósito não encontrado' }
}

/** Button label for the stored file: photos and PNGs are images. */
export function payslipFileLabel(fileName: string): string {
  return /\.(png|jpe?g)$/i.test(fileName) ? 'Baixar imagem' : 'Baixar PDF'
}

/** Error shown when the signed file url cannot be fetched; follows the file kind. */
export function payslipDownloadError(fileName: string): string {
  const noun =
    payslipFileLabel(fileName) === 'Baixar imagem' ? 'a imagem' : 'o PDF'
  return `Não foi possível baixar ${noun}. Tente novamente.`
}

export const PAYSLIP_REPROCESS_CONFIRM = {
  title: 'Ler o holerite de novo?',
  message:
    'Os valores lançados à mão serão trocados pelos que estão no arquivo.',
  action: 'Ler de novo',
}

export const PAYSLIP_DELETE_CONFIRM = {
  title: 'Excluir este holerite?',
  message:
    'O arquivo e os valores lançados serão removidos. Esta ação não pode ser desfeita.',
  action: 'Excluir',
}
