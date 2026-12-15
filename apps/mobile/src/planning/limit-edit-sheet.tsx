import { parseReaisToCents } from '@myfinances/core'
import type { CategoryLimit } from '@myfinances/core/http/limits'
import { useState } from 'react'

import { BottomSheet } from '@/components/bottom-sheet'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

function initialValue(limit: CategoryLimit) {
  const cents = limit.limitCents ?? limit.proposedCents
  return cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',')
}

/** Folha para definir ou mudar o teto; abre com o teto atual ou a proposta. */
export function LimitEditSheet({
  limit,
  saving,
  onSave,
  onClose,
}: {
  limit: CategoryLimit
  saving: boolean
  onSave: (cents: number) => void
  onClose: () => void
}) {
  const [value, setValue] = useState(() => initialValue(limit))
  const cents = parseReaisToCents(value)
  return (
    <BottomSheet visible title={`Teto de ${limit.category}`} onClose={onClose}>
      <TextField
        label="Teto (R$)"
        keyboardType="decimal-pad"
        value={value}
        onChangeText={setValue}
        error={
          value !== '' && cents === null
            ? 'Informe um valor válido.'
            : undefined
        }
      />
      <SubmitButton
        label="Salvar"
        loading={saving}
        disabled={cents === null}
        onPress={() => cents !== null && onSave(cents)}
      />
    </BottomSheet>
  )
}
