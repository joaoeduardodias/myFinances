import { goalLabel, maskMoneyText, sameGoal } from '@myfinances/core'
import {
  type Advisor,
  acceptAdvisorGoal,
  askAdvisor,
  clearAdvisorChat,
  type GoalTarget,
} from '@myfinances/core/http/advisor'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'

const MAX_QUESTION = 300
const UNAVAILABLE = 'Perguntas indisponíveis no momento.'
const NO_ANSWER = 'Não consegui responder agora. Tente de novo.'

function Proposal({
  target,
  goals,
}: {
  target: GoalTarget
  goals: Advisor['goals']
}) {
  const queryClient = useQueryClient()
  const accept = useMutation({
    mutationFn: () => acceptAdvisorGoal(target),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['advisor'] }),
  })
  const label = goalLabel(target)
  if (goals.some((goal) => sameGoal(goal.target, target))) {
    return (
      <Text className="font-label text-sm text-muted-foreground">{`Meta aceita: ${label}`}</Text>
    )
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Aceitar meta: ${label}`}
      disabled={accept.isPending}
      onPress={() => accept.mutate()}
      className="min-h-11 justify-center self-start rounded-lg border border-border px-3"
    >
      <Text className="font-label text-sm text-foreground">{`Aceitar meta: ${label}`}</Text>
    </Pressable>
  )
}

/** The chat kept for 7 days by the API; `suggestions` come from the API rules. */
export function AdvisorChat({
  data,
  suggestions,
}: {
  data: Advisor
  suggestions: string[]
}) {
  const queryClient = useQueryClient()
  const { hidden } = useHideValues()
  const [question, setQuestion] = useState('')
  const [noAnswer, setNoAnswer] = useState(false)

  const ask = useMutation({
    mutationFn: (text: string) => askAdvisor(text),
    onSuccess: ({ answer, proposals }, text) => {
      if (answer === null) {
        setNoAnswer(true)
        setQuestion(text)
        queryClient.invalidateQueries({ queryKey: ['advisor'] })
        return
      }
      queryClient.setQueryData<Advisor>(['advisor'], (old) =>
        old
          ? {
              ...old,
              messages: [
                ...old.messages,
                { role: 'USER', text, proposals: null },
                { role: 'ASSISTANT', text: answer, proposals },
              ],
            }
          : old,
      )
    },
    onError: (_error, text) => {
      setNoAnswer(true)
      setQuestion(text)
    },
  })
  const clear = useMutation({
    mutationFn: () => clearAdvisorChat(),
    onSuccess: () =>
      queryClient.setQueryData<Advisor>(['advisor'], (old) =>
        old ? { ...old, messages: [] } : old,
      ),
  })

  const unavailable = !data.questionsAvailable
  const trimmed = question.trim()

  function send(text: string) {
    if (!text || unavailable || ask.isPending) return
    setNoAnswer(false)
    setQuestion('')
    ask.mutate(text)
  }

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text
          accessibilityRole="header"
          className="font-display text-lg text-foreground"
        >
          Conversa
        </Text>
        {data.messages.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Nova conversa"
            disabled={clear.isPending}
            onPress={() => clear.mutate()}
            className="min-h-11 justify-center px-2"
          >
            <Text className="font-label-strong text-sm text-primary">
              Nova conversa
            </Text>
          </Pressable>
        ) : null}
      </View>

      {!unavailable && suggestions.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <Pressable
              key={suggestion}
              accessibilityRole="button"
              accessibilityLabel={suggestion}
              onPress={() => send(suggestion)}
              className="min-h-11 justify-center rounded-full bg-muted px-4"
            >
              <Text className="font-label text-sm text-foreground">
                {suggestion}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View
        accessibilityLabel="Conversa com o consultor"
        accessibilityLiveRegion="polite"
        className="gap-3"
      >
        {data.messages.map((message, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the conversation only grows at the end
          <View key={index}>
            {message.role === 'USER' ? (
              <Text className="self-end rounded-2xl bg-primary px-3 py-2 font-label text-base text-primary-foreground">
                {maskMoneyText(message.text, hidden)}
              </Text>
            ) : (
              <View className="gap-2 self-start">
                <Text className="font-label text-base text-foreground">
                  {maskMoneyText(message.text, hidden)}
                </Text>
                {message.proposals?.map((target) => (
                  <Proposal
                    key={
                      target.kind === 'CATEGORY' ? target.category : 'SAVINGS'
                    }
                    target={target}
                    goals={data.goals}
                  />
                ))}
              </View>
            )}
          </View>
        ))}
        {ask.isPending ? (
          <>
            <Text className="self-end rounded-2xl bg-primary px-3 py-2 font-label text-base text-primary-foreground">
              {ask.variables}
            </Text>
            <Text
              accessibilityRole="progressbar"
              className="font-label text-sm text-muted-foreground"
            >
              Consultor escrevendo…
            </Text>
          </>
        ) : null}
      </View>

      {unavailable ? (
        <Text className="font-label text-sm text-muted-foreground">
          {UNAVAILABLE}
        </Text>
      ) : noAnswer ? (
        <Text
          accessibilityRole="alert"
          className="font-label text-sm text-destructive"
        >
          {NO_ANSWER}
        </Text>
      ) : null}

      <View className="flex-row items-end gap-2">
        <TextInput
          accessibilityLabel="Pergunte ao consultor"
          placeholder="Pergunte ao consultor"
          value={question}
          maxLength={MAX_QUESTION}
          editable={!unavailable}
          multiline
          onChangeText={setQuestion}
          className="min-h-12 flex-1 rounded-lg border border-input bg-card px-3 py-2 font-label text-base text-foreground"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enviar"
          accessibilityState={{
            disabled: !trimmed || unavailable || ask.isPending,
          }}
          disabled={!trimmed || unavailable || ask.isPending}
          onPress={() => send(trimmed)}
          className="min-h-12 justify-center rounded-lg bg-primary px-4 disabled:opacity-60"
        >
          <Text className="font-label-strong text-base text-primary-foreground">
            Enviar
          </Text>
        </Pressable>
      </View>
    </View>
  )
}
