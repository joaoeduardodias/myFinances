import { formatBrDate, isRealIsoDate, parseBrDate } from '@myfinances/core'
import { useEffect, useState } from 'react'

import { TextField } from './text-field'

/**
 * dd/mm/aaaa for the person, ISO in the form. A text that is not a real date
 * becomes a marker the schema rejects: passing it as typed would let an ISO
 * text typed in this field through.
 */
const NOT_A_DATE = 'not-a-date'

export function DateField({
  label,
  value,
  onChange,
  onBlur,
  error,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  error?: string
}) {
  const [text, setText] = useState(
    isRealIsoDate(value) ? formatBrDate(value) : '',
  )
  // Follow the form when it changes under the field (reset on reopening).
  useEffect(() => {
    if (isRealIsoDate(value) && parseBrDate(text) !== value) {
      setText(formatBrDate(value))
    }
  }, [value, text])

  return (
    <TextField
      label={label}
      value={text}
      onChangeText={(next) => {
        setText(next)
        onChange(parseBrDate(next) ?? (next.trim() ? NOT_A_DATE : ''))
      }}
      onBlur={onBlur}
      error={error}
      autoCapitalize="none"
      autoComplete="off"
      keyboardType="numbers-and-punctuation"
    />
  )
}
