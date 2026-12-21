import {
  getApiErrorMessage,
  PAYSLIP_LINE_KINDS,
  type PayslipLinesFormValues,
  payslipLinesFormSchema,
  payslipLinesToInput,
  payslipToFormValues,
} from '@myfinances/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useFieldArray, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { type PayslipLine, savePayslipLines } from '@/http/payslips'
import { zodResolver } from '@/lib/zod-resolver'

export function PayslipLinesEditor({
  payslipId,
  grossCents,
  netCents,
  lines,
}: {
  payslipId: string
  grossCents: number | null
  netCents: number | null
  lines: PayslipLine[]
}) {
  const queryClient = useQueryClient()
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<PayslipLinesFormValues>({
    resolver: zodResolver(payslipLinesFormSchema),
    defaultValues: payslipToFormValues({
      payslip: { grossCents, netCents },
      lines,
    }),
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' })
  const watched = watch('lines')

  const save = useMutation({
    mutationFn: (input: Parameters<typeof savePayslipLines>[1]) =>
      savePayslipLines(payslipId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payslips'] }),
        queryClient.invalidateQueries({ queryKey: ['payslip', payslipId] }),
      ])
      toast.success('Valores salvos')
    },
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'Não foi possível salvar. Tente novamente.',
        ),
      ),
  })

  function onSubmit(data: PayslipLinesFormValues) {
    save.mutate(payslipLinesToInput(data))
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-6"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="payslip-gross">Bruto (R$)</Label>
          <Input
            id="payslip-gross"
            inputMode="decimal"
            placeholder="0,00"
            {...register('gross')}
          />
          {errors.gross && (
            <p role="alert" className="text-destructive text-sm">
              {errors.gross.message}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="payslip-net">Líquido (R$)</Label>
          <Input
            id="payslip-net"
            inputMode="decimal"
            placeholder="0,00"
            {...register('net')}
          />
          {errors.net && (
            <p role="alert" className="text-destructive text-sm">
              {errors.net.message}
            </p>
          )}
        </div>
      </div>

      {PAYSLIP_LINE_KINDS.map(({ kind, singular, title }) => {
        const rows = fields
          .map((field, index) => ({ field, index }))
          .filter(({ index }) => watched?.[index]?.kind === kind)
        return (
          <section key={kind} className="flex flex-col gap-3">
            <h3 className="text-base font-medium">{title}</h3>
            {rows.map(({ field, index }, n) => {
              const row = errors.lines?.[index]
              return (
                <div key={field.id} className="flex flex-col gap-1">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                    <Input
                      aria-label={`Descrição do ${singular} ${n + 1}`}
                      placeholder="Descrição"
                      {...register(`lines.${index}.description`)}
                    />
                    <Input
                      aria-label={`Referência do ${singular} ${n + 1}`}
                      placeholder="Referência"
                      className="sm:w-32"
                      {...register(`lines.${index}.reference`)}
                    />
                    <Input
                      aria-label={`Valor do ${singular} ${n + 1}`}
                      inputMode="decimal"
                      placeholder="0,00"
                      className="sm:w-32"
                      {...register(`lines.${index}.amount`)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover ${singular} ${n + 1}`}
                      onClick={() => remove(index)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                  {(row?.description || row?.amount) && (
                    <p role="alert" className="text-destructive text-sm">
                      {row.description?.message ?? row.amount?.message}
                    </p>
                  )}
                </div>
              )
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() =>
                append({ kind, description: '', reference: '', amount: '' })
              }
            >
              <Plus aria-hidden />
              {`Adicionar ${singular}`}
            </Button>
          </section>
        )
      })}

      <Button type="submit" className="self-start" disabled={save.isPending}>
        Salvar valores
      </Button>
    </form>
  )
}
