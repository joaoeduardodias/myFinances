import { z } from 'zod'

const day = (message: string) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 31, {
      message,
    })

/** Card closing/due day form, shared by the web page and the app screen. */
export const cardCycleFormSchema = z.object({
  closingDay: day('Fechamento: informe um dia de 1 a 31'),
  dueDay: day('Vencimento: informe um dia de 1 a 31'),
})

export type CardCycleFormValues = z.infer<typeof cardCycleFormSchema>

export function cardCycleToInput(values: CardCycleFormValues): {
  closingDay: number
  dueDay: number
} {
  return {
    closingDay: Number(values.closingDay),
    dueDay: Number(values.dueDay),
  }
}
