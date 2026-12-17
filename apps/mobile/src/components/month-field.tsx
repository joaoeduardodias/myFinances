import { useState } from 'react'

import { TextField } from './text-field'

/** A typed text that is not a month: the schema rejects it instead of dropping the deadline. */
const NOT_A_MONTH = 'not-a-month'

/** Month typed as mm/aaaa; the form value is `YYYY-MM`, '' or an invalid marker. */
export function MonthField({
  label = 'Prazo (mm/aaaa)',
  value,
  onChange,
  onBlur,
  error,
}: {
  label?: string
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  error?: string
}) {
  const [text, setText] = useState(() => {
    const [year, month] = value.split('-')
    return value ? `${month}/${year}` : ''
  })
  return (
    <TextField
      label={label}
      value={text}
      onChangeText={(next) => {
        setText(next)
        const match = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(next.trim())
        onChange(
          match ? `${match[2]}-${match[1]}` : next.trim() ? NOT_A_MONTH : '',
        )
      }}
      onBlur={onBlur}
      error={error}
      keyboardType="numbers-and-punctuation"
      autoComplete="off"
    />
  )
}
