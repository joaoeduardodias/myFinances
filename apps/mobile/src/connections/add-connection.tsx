import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Text, View } from 'react-native'
import { z } from 'zod'

import { ActionButton } from '@/components/action-button'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { SectionCard } from '@/home/section-card'

const schema = z.object({
  itemId: z.string().trim().uuid({ message: 'itemId inválido' }),
})

type FormData = z.infer<typeof schema>

export function AddConnection({
  busy,
  error,
  onConnect,
  onAddItem,
}: {
  busy: boolean
  error: string | null
  onConnect: () => void
  onAddItem: (itemId: string) => Promise<unknown>
}) {
  const { control, handleSubmit, reset } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { itemId: '' },
  })

  const submit = handleSubmit(async ({ itemId }) => {
    const added = await onAddItem(itemId).then(
      () => true,
      () => false,
    )
    if (added) reset()
  })

  return (
    <SectionCard testID="add-connection">
      <View className="gap-1">
        <Text
          accessibilityRole="header"
          className="font-display text-lg text-foreground"
        >
          Conectar banco
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          O Meu Pluggy permite até 5 conexões e só uso pessoal.
        </Text>
      </View>
      <Text className="font-label text-sm text-foreground">
        {
          '1. Conecte seus bancos em meu.pluggy.ai.\n2. Toque em Conectar com Meu Pluggy e autorize o banco que quer trazer.'
        }
      </Text>
      <SubmitButton
        label="Conectar com Meu Pluggy"
        disabled={busy}
        onPress={onConnect}
      />

      <View className="gap-3 border-t border-border pt-4">
        <Text className="font-label-strong text-sm text-foreground">
          Outra forma de conectar
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Se preferir, cole o itemId do Dashboard da Pluggy.
        </Text>
        <Controller
          control={control}
          name="itemId"
          render={({ field, fieldState }) => (
            <TextField
              label="itemId"
              autoCapitalize="none"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
        <ActionButton label="Adicionar" disabled={busy} onPress={submit} />
      </View>
      <FormError message={error} />
    </SectionCard>
  )
}
