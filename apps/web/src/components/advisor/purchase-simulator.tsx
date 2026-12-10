import {
  type PurchaseForm,
  purchaseFormSchema,
  toSimulationInput,
} from '@myfinances/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon } from 'lucide-react'
import { forwardRef, useState } from 'react'
import { type FieldError, useForm } from 'react-hook-form'

import { NativeSelect } from '@/components/native-select'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createSimulation, type PurchaseSimulation } from '@/http/advisor'
import { zodResolver } from '@/lib/zod-resolver'

export const SIMULATIONS_KEY = ['advisor-simulations'] as const

const EMPTY: PurchaseForm = {
  description: '',
  total: '',
  installments: '1',
  paymentMethod: 'CASH',
  firstDueDate: '',
}

function FieldMessage({ id, error }: { id: string; error?: FieldError }) {
  if (!error) return null
  return (
    <p id={id} role="alert" className="text-destructive text-sm">
      {error.message}
    </p>
  )
}

export const PurchaseSimulator = forwardRef<HTMLInputElement>(
  function PurchaseSimulator(_props, descriptionRef) {
    const queryClient = useQueryClient()
    const [failed, setFailed] = useState(false)
    const {
      register,
      handleSubmit,
      reset,
      watch,
      formState: { errors },
    } = useForm<PurchaseForm>({
      resolver: zodResolver(purchaseFormSchema),
      defaultValues: EMPTY,
    })
    const method = watch('paymentMethod')

    const create = useMutation({
      mutationFn: (input: Parameters<typeof createSimulation>[0]) =>
        createSimulation(input),
      onSuccess: ({ simulation }) => {
        queryClient.setQueryData<{ simulations: PurchaseSimulation[] }>(
          SIMULATIONS_KEY,
          (old) => ({
            simulations: [simulation, ...(old?.simulations ?? [])],
          }),
        )
        reset(EMPTY)
      },
      onError: () => setFailed(true),
    })

    const description = register('description')

    return (
      <Card>
        <CardHeader>
          <CardTitle>Posso comprar?</CardTitle>
          <CardDescription>
            O app calcula com os seus números; o consultor só comenta se você
            pedir.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            noValidate
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={handleSubmit((form) => {
              setFailed(false)
              create.mutate(toSimulationInput(form))
            })}
          >
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="purchase-description">O que vai comprar</Label>
              <Input
                id="purchase-description"
                maxLength={80}
                aria-invalid={!!errors.description}
                aria-describedby={
                  errors.description ? 'purchase-description-error' : undefined
                }
                {...description}
                ref={(element) => {
                  description.ref(element)
                  if (typeof descriptionRef === 'function')
                    descriptionRef(element)
                  else if (descriptionRef) descriptionRef.current = element
                }}
              />
              <FieldMessage
                id="purchase-description-error"
                error={errors.description}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="purchase-total">Valor total</Label>
              <Input
                id="purchase-total"
                inputMode="decimal"
                placeholder="0,00"
                aria-invalid={!!errors.total}
                aria-describedby={
                  errors.total ? 'purchase-total-error' : undefined
                }
                {...register('total')}
              />
              <FieldMessage id="purchase-total-error" error={errors.total} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="purchase-method">Forma de pagamento</Label>
              <NativeSelect id="purchase-method" {...register('paymentMethod')}>
                <option value="CASH">À vista ou Pix</option>
                <option value="CARD">Cartão</option>
                <option value="BOOKLET">Carnê ou boleto</option>
              </NativeSelect>
            </div>
            {method !== 'CASH' && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="purchase-installments">Parcelas</Label>
                <Input
                  id="purchase-installments"
                  inputMode="numeric"
                  aria-invalid={!!errors.installments}
                  aria-describedby={
                    errors.installments
                      ? 'purchase-installments-error'
                      : undefined
                  }
                  {...register('installments')}
                />
                <FieldMessage
                  id="purchase-installments-error"
                  error={errors.installments}
                />
              </div>
            )}
            {method === 'BOOKLET' && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="purchase-first-due">Primeiro vencimento</Label>
                <Input
                  id="purchase-first-due"
                  type="date"
                  aria-invalid={!!errors.firstDueDate}
                  aria-describedby={
                    errors.firstDueDate ? 'purchase-first-due-error' : undefined
                  }
                  {...register('firstDueDate')}
                />
                <FieldMessage
                  id="purchase-first-due-error"
                  error={errors.firstDueDate}
                />
              </div>
            )}
            {failed && (
              <p
                role="alert"
                className="text-destructive text-sm sm:col-span-2"
              >
                Não foi possível simular. Tente novamente.
              </p>
            )}
            <Button
              type="submit"
              className="sm:col-span-2 sm:justify-self-start"
              disabled={create.isPending}
            >
              {create.isPending && (
                <Loader2Icon className="animate-spin" aria-hidden />
              )}
              Simular
            </Button>
          </form>
        </CardContent>
      </Card>
    )
  },
)
