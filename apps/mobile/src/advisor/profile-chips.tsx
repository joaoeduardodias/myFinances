import { familyLabel } from '@myfinances/core'
import {
  type Advisor,
  type AdvisorProfile,
  updateAdvisorProfile,
} from '@myfinances/core/http/advisor'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

const MAX_DEPENDENTS = 20

export function ProfileChips({ profile }: { profile: AdvisorProfile }) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: (dependents: number | null) => updateAdvisorProfile(dependents),
    onSuccess: ({ profile: saved }) => {
      queryClient.setQueryData<Advisor>(['advisor'], (old) =>
        old ? { ...old, profile: saved } : old,
      )
      setEditing(false)
    },
    onError: () => setError('Não foi possível salvar. Tente novamente.'),
  })

  function submit() {
    setError(null)
    const trimmed = text.trim()
    if (trimmed === '') return save.mutate(null)
    if (!/^\d+$/.test(trimmed) || Number(trimmed) > MAX_DEPENDENTS) {
      setError(`Informe de 0 a ${MAX_DEPENDENTS} dependentes.`)
      return
    }
    save.mutate(Number(trimmed))
  }

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text className="rounded-full bg-muted px-3 py-1.5 font-label text-sm text-foreground">
          {familyLabel(profile.dependents)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ajustar"
          onPress={() => {
            setText(
              profile.dependents === null ? '' : String(profile.dependents),
            )
            setError(null)
            setEditing(true)
          }}
          className="min-h-11 justify-center px-2"
        >
          <Text className="font-label-strong text-sm text-primary">
            Ajustar
          </Text>
        </Pressable>
      </View>
      {editing ? (
        <View className="gap-3 rounded-lg border border-border bg-card p-4">
          <TextField
            label="Dependentes"
            value={text}
            onChangeText={setText}
            keyboardType="number-pad"
          />
          <Text className="font-label text-sm text-muted-foreground">
            Deixe vazio para não informar.
          </Text>
          <FormError message={error} />
          <SubmitButton
            label="Salvar"
            loading={save.isPending}
            onPress={submit}
          />
        </View>
      ) : null}
    </View>
  )
}
