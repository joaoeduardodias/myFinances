import {
  ADVICE_STYLE_QUOTE,
  ADVICE_STYLES,
  type AdviceStyle,
  OPTION_LABEL,
} from '@myfinances/core'
import type { Advisor } from '@myfinances/core/http/advisor'
import {
  queriesUsingProfile,
  updateProfileAnswers,
} from '@myfinances/core/http/profile'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Text, View } from 'react-native'

import { OptionCard } from '@/onboarding/option-card'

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
    <View accessibilityRole="radiogroup" className="gap-3">
      <Text className="font-label-strong text-base text-foreground">
        Como prefere os conselhos?
      </Text>
      {ADVICE_STYLES.map((style) => (
        <OptionCard
          key={style}
          label={OPTION_LABEL.adviceStyle[style]}
          description={ADVICE_STYLE_QUOTE[style]}
          checked={chosen === style}
          disabled={save.isPending}
          onSelect={() => save.mutate(style)}
        />
      ))}
      {notice === 'saved' ? (
        <Text className="font-label text-sm text-income">
          Estilo de conselho salvo.
        </Text>
      ) : null}
      {notice === 'failed' ? (
        <Text
          accessibilityRole="alert"
          className="font-label text-sm text-destructive"
        >
          Não foi possível salvar o estilo. Tente novamente.
        </Text>
      ) : null}
    </View>
  )
}
