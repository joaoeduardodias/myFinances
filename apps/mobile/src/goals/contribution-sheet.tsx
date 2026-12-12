import {
  arrivalText,
  formatBRL,
  getApiErrorMessage,
  goalProgressPercent,
  isRealIsoDate,
  LINKED_CONTRIBUTION_TEXT,
  monthsToTarget,
  parseReaisToCents,
  todayInSaoPaulo,
} from '@myfinances/core'
import {
  createContribution,
  type SavingsGoal,
} from '@myfinances/core/http/goals'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { BottomSheet } from '@/components/bottom-sheet'
import { ChoiceChips } from '@/components/choice-chips'
import { DateField } from '@/components/date-field'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

import { centsToInput, invalidateGoals, percentText } from './goal-ui'

type Kind = 'DEPOSIT' | 'WITHDRAWAL'

const KIND_OPTIONS = [
  { value: 'DEPOSIT', label: 'Aporte' },
  { value: 'WITHDRAWAL', label: 'Resgate' },
] as const

function outlook(goal: SavingsGoal, savedCents: number, currentMonth: string) {
  const next = { ...goal, savedCents }
  return `${percentText(goalProgressPercent(next))} · ${arrivalText(monthsToTarget(next), currentMonth)}`
}

export function ContributionSheet({
  goal,
  freeSurplusCents,
  visible,
  onClose,
}: {
  goal: SavingsGoal
  freeSurplusCents: number | null
  visible: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [kind, setKind] = useState<Kind>('DEPOSIT')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayInSaoPaulo())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const currentMonth = todayInSaoPaulo().slice(0, 7)
  const linked = goal.mode === 'LINKED'
  const amountCents = parseReaisToCents(amount)
  const missing = Math.max(0, goal.targetCents - goal.savedCents)
  const after = amountCents
    ? goal.savedCents + (kind === 'DEPOSIT' ? amountCents : -amountCents)
    : null

  // Reopening starts from scratch, with today's date.
  useEffect(() => {
    if (!visible) {
      setKind('DEPOSIT')
      setAmount('')
      setDate(todayInSaoPaulo())
      setNote('')
      setError(null)
    }
  }, [visible])

  const save = useMutation({
    mutationFn: () =>
      createContribution(goal.id, {
        kind,
        amountCents: amountCents ?? 0,
        date,
        note: note.trim() || null,
      }),
    onMutate: () => setError(null),
    onSuccess: async () => {
      await invalidateGoals(queryClient)
      onClose()
    },
    onError: async (e) => {
      console.warn('Failed to record the contribution', e)
      setError(await getApiErrorMessage(e, 'Não foi possível registrar.'))
    },
  })

  function submit() {
    if (!amountCents) return setError('Informe um valor maior que zero.')
    if (!isRealIsoDate(date)) return setError('Informe uma data válida.')
    if (date > todayInSaoPaulo())
      return setError('A data não pode ser no futuro.')
    save.mutate()
  }

  const shortcuts = [
    freeSurplusCents && freeSurplusCents > 0
      ? { label: 'Sobra livre', cents: freeSurplusCents }
      : null,
    missing > 0 ? { label: 'O que falta', cents: missing } : null,
  ].filter((s): s is { label: string; cents: number } => s !== null)

  return (
    <BottomSheet
      visible={visible}
      title={linked ? 'Simular aporte extra' : 'Aporte extra'}
      onClose={onClose}
    >
      {linked ? (
        <Text className="font-label text-sm text-muted-foreground">
          {LINKED_CONTRIBUTION_TEXT}
        </Text>
      ) : null}
      {linked ? null : (
        <ChoiceChips
          label="Tipo"
          options={[...KIND_OPTIONS]}
          value={kind}
          onChange={setKind}
        />
      )}
      <TextField
        label="Valor"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        autoComplete="off"
      />
      {shortcuts.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {shortcuts.map((s) => (
            <ActionButton
              key={s.label}
              label={`${s.label} · ${formatBRL(s.cents)}`}
              onPress={() => setAmount(centsToInput(s.cents))}
            />
          ))}
        </View>
      ) : null}
      {linked ? null : (
        <>
          <DateField
            label="Data"
            value={date}
            onChange={setDate}
            onBlur={() => {}}
          />
          <TextField label="Observação" value={note} onChangeText={setNote} />
        </>
      )}
      <View className="gap-1 rounded-lg bg-muted/40 p-3">
        <Text className="font-label text-sm text-foreground">{`Agora: ${outlook(goal, goal.savedCents, currentMonth)}`}</Text>
        {after !== null ? (
          <Text className="font-label-strong text-sm text-foreground">
            {`Depois: ${outlook(goal, Math.max(0, after), currentMonth)}`}
          </Text>
        ) : null}
      </View>
      <FormError message={error} />
      {linked ? null : (
        <SubmitButton
          label="Registrar"
          loading={save.isPending}
          onPress={submit}
        />
      )}
    </BottomSheet>
  )
}
