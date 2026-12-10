import { z } from 'zod'

import { isRealIsoDate } from './date-input'
import type { SimulationInput } from './http/advisor'
import { parseReaisToCents } from './money'

const MAX_INSTALLMENTS = 600
const INSTALLMENTS = /^\d+$/

function parseInstallments(text: string): number | null {
  if (!INSTALLMENTS.test(text.trim())) return null
  const value = Number(text.trim())
  return value >= 1 && value <= MAX_INSTALLMENTS ? value : null
}

/** "Posso comprar?" form, shared by the web page and the app screen. */
export const purchaseFormSchema = z
  .object({
    description: z.string().trim().min(1, 'Informe o que vai comprar.').max(80),
    total: z
      .string()
      .refine(
        (v) => parseReaisToCents(v) !== null,
        'Informe um valor maior que zero.',
      ),
    installments: z.string(),
    paymentMethod: z.enum(['CASH', 'CARD', 'BOOKLET']),
    /** `yyyy-mm-dd`; only used for booklet. */
    firstDueDate: z.string(),
  })
  .superRefine((form, ctx) => {
    if (form.paymentMethod === 'CASH') {
      if (form.installments.trim() !== '' && form.installments.trim() !== '1') {
        ctx.addIssue({
          code: 'custom',
          path: ['installments'],
          message: 'À vista é em 1 parcela.',
        })
      }
    } else if (parseInstallments(form.installments) === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['installments'],
        message: `Informe de 1 a ${MAX_INSTALLMENTS} parcelas.`,
      })
    }
    if (form.paymentMethod === 'BOOKLET') {
      if (!form.firstDueDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['firstDueDate'],
          message: 'Informe a data do primeiro vencimento.',
        })
      } else if (!isRealIsoDate(form.firstDueDate)) {
        ctx.addIssue({
          code: 'custom',
          path: ['firstDueDate'],
          message: 'Data inválida.',
        })
      }
    }
  })

export type PurchaseForm = z.infer<typeof purchaseFormSchema>

/** Form values (already validated) to the API payload. */
export function toSimulationInput(form: PurchaseForm): SimulationInput {
  const input: SimulationInput = {
    description: form.description.trim(),
    totalCents: parseReaisToCents(form.total) ?? 0,
    installments:
      form.paymentMethod === 'CASH'
        ? 1
        : (parseInstallments(form.installments) ?? 1),
    paymentMethod: form.paymentMethod,
  }
  return form.paymentMethod === 'BOOKLET'
    ? { ...input, firstDueDate: form.firstDueDate }
    : input
}
