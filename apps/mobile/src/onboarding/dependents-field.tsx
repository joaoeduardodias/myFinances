import {
  DEPENDENT_KINDS,
  EMPTY_DEPENDENT_FORM,
  OPTION_LABEL,
  type ProfileForm,
} from '@myfinances/core'
import {
  type Control,
  Controller,
  type FieldErrors,
  useFieldArray,
} from 'react-hook-form'
import { Pressable, Text, View } from 'react-native'

import { ChoiceChips } from '@/components/choice-chips'
import { TextField } from '@/components/text-field'

const MAX_DEPENDENTS = 20
const KIND_OPTIONS = DEPENDENT_KINDS.map((value) => ({
  value,
  label: OPTION_LABEL.dependentKind[value],
}))

function CounterButton({
  label,
  glyph,
  disabled,
  onPress,
}: {
  label: string
  glyph: string
  disabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="size-11 items-center justify-center rounded-lg border border-border bg-card disabled:opacity-40"
    >
      <Text className="font-label-strong text-lg text-foreground">{glyph}</Text>
    </Pressable>
  )
}

/** "Alguém depende de você?": counter plus one card per dependent. */
export function DependentsField({
  control,
  errors,
}: {
  control: Control<ProfileForm>
  errors: FieldErrors<ProfileForm>
}) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'dependents',
  })

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Text className="font-label-strong text-sm text-foreground">
            Alguém depende de você?
          </Text>
          <Text className="font-label text-xs text-muted-foreground">
            Influencia o tamanho da reserva de emergência.
          </Text>
        </View>
        <CounterButton
          label="Remover dependente"
          glyph="−"
          disabled={fields.length === 0}
          onPress={() => remove(fields.length - 1)}
        />
        <Text
          accessibilityLabel={`${fields.length} dependentes`}
          className="w-6 text-center font-label-strong text-base text-foreground"
        >
          {fields.length}
        </Text>
        <CounterButton
          label="Adicionar dependente"
          glyph="+"
          disabled={fields.length >= MAX_DEPENDENTS}
          onPress={() => append(EMPTY_DEPENDENT_FORM)}
        />
      </View>
      {fields.map((field, index) => {
        const fieldErrors = errors.dependents?.[index]
        return (
          <View
            key={field.id}
            accessibilityLabel={`Dependente ${index + 1}`}
            className="gap-3 rounded-xl border border-border bg-muted p-3"
          >
            <Controller
              control={control}
              name={`dependents.${index}.name`}
              render={({ field: f }) => (
                <TextField
                  label="Nome"
                  value={f.value}
                  onChangeText={f.onChange}
                  onBlur={f.onBlur}
                  error={fieldErrors?.name?.message}
                />
              )}
            />
            <Controller
              control={control}
              name={`dependents.${index}.kind`}
              render={({ field: f }) => (
                <ChoiceChips
                  label="Parentesco"
                  options={KIND_OPTIONS}
                  value={f.value}
                  onChange={f.onChange}
                />
              )}
            />
            <Controller
              control={control}
              name={`dependents.${index}.birthYear`}
              render={({ field: f }) => (
                <TextField
                  label="Ano de nascimento"
                  value={f.value}
                  onChangeText={f.onChange}
                  onBlur={f.onBlur}
                  keyboardType="number-pad"
                  error={fieldErrors?.birthYear?.message}
                />
              )}
            />
            <Controller
              control={control}
              name={`dependents.${index}.monthlyCost`}
              render={({ field: f }) => (
                <TextField
                  label="Custo por mês (R$)"
                  value={f.value}
                  onChangeText={f.onChange}
                  onBlur={f.onBlur}
                  keyboardType="decimal-pad"
                  error={fieldErrors?.monthlyCost?.message}
                />
              )}
            />
          </View>
        )
      })}
      {errors.dependents?.root?.message || errors.dependents?.message ? (
        <Text className="font-label text-sm text-destructive">
          {errors.dependents?.root?.message ?? errors.dependents?.message}
        </Text>
      ) : null}
    </View>
  )
}
