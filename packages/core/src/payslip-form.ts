import { z } from 'zod'

import type {
  Payslip,
  PayslipLine,
  PayslipLineKind,
  PayslipLinesInput,
} from './http/payslips'
import { centsToInput, parseReaisToCents } from './money'

const validAmount = (v: string) => parseReaisToCents(v) !== null

/** Payslip values editor, shared by the web page and the app screen. */
export const payslipLinesFormSchema = z.object({
  gross: z.string().refine((v) => v.trim() === '' || validAmount(v), {
    message: 'Informe um bruto válido',
  }),
  net: z.string().refine(validAmount, { message: 'Informe o líquido' }),
  lines: z.array(
    z.object({
      kind: z.enum(['EARNING', 'DEDUCTION']),
      description: z
        .string()
        .trim()
        .min(1, { message: 'Descrição obrigatória' }),
      reference: z.string(),
      amount: z.string().refine(validAmount, {
        message: 'Informe um valor válido',
      }),
    }),
  ),
})

export type PayslipLinesFormValues = z.infer<typeof payslipLinesFormSchema>

export const PAYSLIP_LINE_KINDS: {
  kind: PayslipLineKind
  singular: string
  title: string
}[] = [
  { kind: 'EARNING', singular: 'provento', title: 'Proventos' },
  { kind: 'DEDUCTION', singular: 'desconto', title: 'Descontos' },
]

export function payslipToFormValues(detail: {
  payslip: Pick<Payslip, 'grossCents' | 'netCents'>
  lines: PayslipLine[]
}): PayslipLinesFormValues {
  return {
    gross: centsToInput(detail.payslip.grossCents),
    net: centsToInput(detail.payslip.netCents),
    lines: detail.lines.map((l) => ({
      kind: l.kind,
      description: l.description,
      reference: l.reference ?? '',
      amount: centsToInput(l.amountCents),
    })),
  }
}

/** Form values (already validated) to the API body. */
export function payslipLinesToInput(
  values: PayslipLinesFormValues,
): PayslipLinesInput {
  const gross = values.gross.trim() ? parseReaisToCents(values.gross) : null
  return {
    ...(gross !== null && { grossCents: gross }),
    netCents: parseReaisToCents(values.net) ?? 0,
    lines: values.lines.map((l) => ({
      kind: l.kind,
      description: l.description.trim(),
      reference: l.reference.trim() || null,
      amountCents: parseReaisToCents(l.amount) ?? 0,
    })),
  }
}
