import {
  DEPENDENT_KINDS,
  EMPTY_DEPENDENT_FORM,
  OPTION_LABEL,
  type ProfileForm,
} from '@myfinances/core'
import { MinusIcon, PlusIcon } from 'lucide-react'
import {
  type Control,
  type FieldErrors,
  type UseFormRegister,
  useFieldArray,
} from 'react-hook-form'

import { NativeSelect } from '@/components/native-select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const MAX_DEPENDENTS = 20

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="alert" className="text-destructive text-sm">
      {message}
    </p>
  )
}

/** "Alguém depende de você?": counter plus one card per dependent. */
export function DependentsField({
  control,
  register,
  errors,
}: {
  control: Control<ProfileForm>
  register: UseFormRegister<ProfileForm>
  errors: FieldErrors<ProfileForm>
}) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'dependents',
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Alguém depende de você?</p>
          <p className="text-muted-foreground text-xs">
            Influencia o tamanho da reserva de emergência.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Remover dependente"
            disabled={fields.length === 0}
            onClick={() => remove(fields.length - 1)}
          >
            <MinusIcon aria-hidden />
          </Button>
          <output
            aria-label="Dependentes"
            className="w-6 text-center font-medium"
          >
            {fields.length}
          </output>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Adicionar dependente"
            disabled={fields.length >= MAX_DEPENDENTS}
            onClick={() => append(EMPTY_DEPENDENT_FORM)}
          >
            <PlusIcon aria-hidden />
          </Button>
        </div>
      </div>
      {fields.map((field, index) => {
        const id = (name: string) => `dependent-${index}-${name}`
        const fieldErrors = errors.dependents?.[index]
        return (
          <fieldset
            key={field.id}
            aria-label={`Dependente ${index + 1}`}
            className="bg-muted/50 grid gap-3 rounded-md p-3 sm:grid-cols-2"
          >
            <div className="flex flex-col gap-1">
              <Label htmlFor={id('name')}>Nome</Label>
              <Input
                id={id('name')}
                {...register(`dependents.${index}.name`)}
              />
              <FieldError message={fieldErrors?.name?.message} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={id('kind')}>Parentesco</Label>
              <NativeSelect
                id={id('kind')}
                {...register(`dependents.${index}.kind`)}
              >
                {DEPENDENT_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {OPTION_LABEL.dependentKind[kind]}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={id('year')}>Ano de nascimento</Label>
              <Input
                id={id('year')}
                inputMode="numeric"
                placeholder="2020"
                {...register(`dependents.${index}.birthYear`)}
              />
              <FieldError message={fieldErrors?.birthYear?.message} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={id('cost')}>Custo por mês (R$)</Label>
              <Input
                id={id('cost')}
                inputMode="decimal"
                placeholder="0,00"
                {...register(`dependents.${index}.monthlyCost`)}
              />
              <FieldError message={fieldErrors?.monthlyCost?.message} />
            </div>
          </fieldset>
        )
      })}
      <FieldError
        message={errors.dependents?.root?.message ?? errors.dependents?.message}
      />
    </div>
  )
}
