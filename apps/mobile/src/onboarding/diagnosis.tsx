import Ionicons from '@expo/vector-icons/Ionicons'
import { formatBRL, OPTION_LABEL, PRIORITY_FOCUS_LABEL } from '@myfinances/core'
import type { ProfileAnswersResponse } from '@myfinances/core/http/profile'
import { themes } from '@myfinances/tokens'
import { router } from 'expo-router'
import { Pressable, ScrollView, Text, View } from 'react-native'

import { SubmitButton } from '@/components/submit-button'
import { useTheme } from '@/theme/theme-provider'

import { FinoAvatar } from './fino-avatar'

/** Last screen of the onboarding: the base the app calculated, and the Open Finance invite. */
export function Diagnosis({ profile }: { profile: ProfileAnswersResponse }) {
  const colors = themes[useTheme().resolved]
  const { answers, reserve } = profile
  const income =
    answers.monthlyIncomeCents !== null
      ? formatBRL(answers.monthlyIncomeCents)
      : answers.incomeRange
        ? OPTION_LABEL.incomeRange[answers.incomeRange]
        : '—'

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="grow justify-between gap-6 px-5 pb-8 pt-12"
    >
      <View className="gap-6">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Ionicons name="ribbon" size={20} color={colors.primary} />
            <Text className="font-label-strong text-base text-primary">
              Perfil Concluído
            </Text>
          </View>
          <Text className="font-label text-sm text-muted-foreground">100%</Text>
        </View>
        <View className="flex-row items-start gap-4">
          <FinoAvatar />
          <Text className="flex-1 rounded-xl rounded-tl-none bg-muted p-4 font-label text-base text-foreground">
            Tudo pronto! Já calculei sua base financeira. Conecte seu banco pelo
            Open Finance para eu acompanhar seus gastos automaticamente.
          </Text>
        </View>
        <View className="rounded-xl border-2 border-b-4 border-border bg-card">
          <Row label="Renda mensal mapeada" value={income} />
          <Row
            label={`Reserva ideal (família)${reserve.estimated ? ' · estimativa' : ''}`}
            value={
              reserve.targetCents === null
                ? '—'
                : formatBRL(reserve.targetCents)
            }
          />
          <Row
            label="Foco principal"
            value={
              answers.mainPriority
                ? PRIORITY_FOCUS_LABEL[answers.mainPriority]
                : '—'
            }
            last
          />
        </View>
      </View>
      <View className="gap-3">
        <View className="flex-row items-center justify-center gap-2">
          <Ionicons
            name="shield-checkmark-outline"
            size={16}
            color={colors['muted-foreground']}
          />
          <Text className="font-label text-sm text-muted-foreground">
            Pluggy Open Finance • Padrão BACEN
          </Text>
        </View>
        <SubmitButton
          label="Conectar banco agora"
          onPress={() => {
            // Sign up and the onboarding replace the stack: Início goes
            // underneath first, so "Voltar" in Conexões has somewhere to go.
            router.replace('/')
            router.push('/connections?connect=1')
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ir para o painel e conectar depois"
          onPress={() => router.replace('/')}
          className="min-h-12 items-center justify-center"
        >
          <Text className="font-label-strong text-base text-primary">
            Ir para o painel e conectar depois
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  )
}

function Row({
  label,
  value,
  last = false,
}: {
  label: string
  value: string
  last?: boolean
}) {
  return (
    <View
      className={`flex-row items-center justify-between gap-3 p-4 ${last ? '' : 'border-b border-border'}`}
    >
      <Text className="flex-1 font-label text-base text-muted-foreground">
        {label}
      </Text>
      <Text className="font-label-strong text-lg text-foreground">{value}</Text>
    </View>
  )
}
