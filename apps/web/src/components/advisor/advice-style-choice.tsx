import {
  ADVICE_STYLE_QUOTE,
  ADVICE_STYLES,
  type AdviceStyle,
  OPTION_LABEL,
} from '@myfinances/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { OptionCard } from '@/components/onboarding/option-card'
import type { Advisor } from '@/http/advisor'
import { queriesUsingProfile, updateProfileAnswers } from '@/http/profile'

/** The advice style left the onboarding: it is chosen here, on the Consultor. */
export function AdviceStyleChoice({ saved }: { saved: AdviceStyle | null }) {
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState<'saved' | 'failed' | null>(null)
  const save = useMutation({
    mutationFn: (adviceStyle: AdviceStyle) =>
      updateProfileAnswers({ adviceStyle }),
    onMutate: () => setNotice(null),
    onSuccess: (_, adviceStyle) => {
      queryClient.setQueryData<Advisor>(['advisor'], (old) =>
        old ? { ...old, profile: { ...old.profile, adviceStyle } } : old,
      )
      for (const queryKey of queriesUsingProfile)
        void queryClient.invalidateQueries({ queryKey })
      setNotice('saved')
    },
    onError: () => setNotice('failed'),
  })
  // While saving, show the new choice; on failure it falls back to the saved one.
  const chosen = save.isPending ? save.variables : saved

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 font-medium">Como prefere os conselhos?</legend>
      {ADVICE_STYLES.map((style) => (
        <OptionCard
          key={style}
          name="advice-style"
          label={OPTION_LABEL.adviceStyle[style]}
          description={ADVICE_STYLE_QUOTE[style]}
          checked={chosen === style}
          disabled={save.isPending}
          onSelect={() => save.mutate(style)}
        />
      ))}
      {notice === 'saved' && (
        <p role="status" className="text-income text-sm">
          Estilo de conselho salvo.
        </p>
      )}
      {notice === 'failed' && (
        <p role="alert" className="text-destructive text-sm">
          Não foi possível salvar o estilo. Tente novamente.
        </p>
      )}
    </fieldset>
  )
}
