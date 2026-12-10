import { z } from 'zod'

import { descriptionKey } from '@/lib/finance/description-key'

import { isoDate } from '../transactions/transaction-schema'

const MAX_INSTALLMENTS = 600
const MAX_TOTAL_CENTS = 1_000_000_000

export const paymentMethodSchema = z.enum(['CASH', 'CARD', 'BOOKLET'])
export const purchaseDecisionSchema = z.enum(['PENDING', 'BOUGHT', 'WAITING'])

export const simulationInput = z
  .object({
    description: z.string().trim().min(1, 'Informe o que vai comprar.').max(80),
    totalCents: z.number().int().min(1, 'Informe um valor maior que zero.').max(MAX_TOTAL_CENTS),
    installments: z.number().int().min(1).max(MAX_INSTALLMENTS, `Informe de 1 a ${MAX_INSTALLMENTS} parcelas.`),
    paymentMethod: paymentMethodSchema,
    firstDueDate: isoDate.optional(),
  })
  .superRefine((input, ctx) => {
    if (!descriptionKey(input.description)) {
      ctx.addIssue({ code: 'custom', path: ['description'], message: 'A descrição precisa ter ao menos uma letra.' })
    }
    if (input.paymentMethod === 'CASH' && input.installments !== 1) {
      ctx.addIssue({ code: 'custom', path: ['installments'], message: 'À vista é em 1 parcela.' })
    }
    if (input.paymentMethod === 'BOOKLET' && !input.firstDueDate) {
      ctx.addIssue({ code: 'custom', path: ['firstDueDate'], message: 'Informe a data do primeiro vencimento.' })
    }
    if (input.paymentMethod !== 'BOOKLET' && input.firstDueDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['firstDueDate'],
        message: 'A data do primeiro vencimento é só para carnê ou boleto.',
      })
    }
  })

export type SimulationInput = z.infer<typeof simulationInput>

export const purchaseResultSchema = z.object({
  installmentCents: z.number().int(),
  spendable: z.object({
    beforeCents: z.number().int(),
    afterCents: z.number().int(),
    untilDate: z.string().nullable(),
    noIncomeConfigured: z.boolean(),
  }),
  typicalSurplus: z.object({ beforeCents: z.number().int(), afterCents: z.number().int() }).nullable(),
  wait: z.object({ months: z.number().int(), month: z.string() }).nullable(),
})

export const simulationView = z.object({
  id: z.string(),
  description: z.string(),
  totalCents: z.number().int(),
  installments: z.number().int(),
  paymentMethod: paymentMethodSchema,
  firstDueDate: z.string().nullable(),
  decision: purchaseDecisionSchema,
  alertActive: z.boolean(),
  alertedAt: z.string().nullable(),
  recurrenceId: z.string().nullable(),
  comment: z.string().nullable(),
  createdAt: z.string(),
  result: purchaseResultSchema,
})

export type SimulationView = z.infer<typeof simulationView>
