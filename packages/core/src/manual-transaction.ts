import { z } from 'zod'

import { isRealIsoDate } from './date-input'
import type { ManualTransactionInput } from './http/transactions'
import { parseReaisToCents } from './money'

/** Form of "Lançar manualmente", shared by the web dialog and the app sheet. */
export const manualTransactionSchema = z.object({
  kind: z.enum(['expense', 'income']),
  date: z
    .string()
    .min(1, { message: 'Informe a data', abort: true })
    .refine(isRealIsoDate, { message: 'Informe uma data válida' }),
  description: z.string().trim().min(1, { message: 'Descrição obrigatória' }),
  amount: z.string().refine((v) => parseReaisToCents(v) !== null, {
    message: 'Informe um valor válido',
  }),
  category: z.string(),
})

export type ManualTransactionForm = z.infer<typeof manualTransactionSchema>

/** Form values to the API payload; `null` when the amount is not a valid value. */
export function toManualTransactionInput(
  data: ManualTransactionForm,
): ManualTransactionInput | null {
  const cents = parseReaisToCents(data.amount)
  if (cents === null) return null
  return {
    date: data.date,
    description: data.description.trim(),
    amountCents: data.kind === 'income' ? cents : -cents,
    category: data.category || undefined,
  }
}
