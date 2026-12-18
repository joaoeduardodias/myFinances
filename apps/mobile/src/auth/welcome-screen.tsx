import Ionicons from '@expo/vector-icons/Ionicons'
import { themes } from '@myfinances/tokens'
import { Link } from 'expo-router'
import { Pressable, ScrollView, Text, View } from 'react-native'

import { FinoAvatar } from '@/onboarding/fino-avatar'
import { useTheme } from '@/theme/theme-provider'

/** First screen for a logged-out visitor, as in the FINORA design. */
export function WelcomeScreen() {
  const colors = themes[useTheme().resolved]
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="grow justify-between gap-6 px-5 pb-8 pt-12"
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <View className="size-9 items-center justify-center rounded-lg bg-primary">
            <Ionicons
              name="wallet"
              size={20}
              color={colors['primary-foreground']}
            />
          </View>
          <Text className="font-display text-xl text-foreground">FINORA</Text>
        </View>
        <Text className="rounded-full border border-border bg-muted px-2.5 py-1 font-label-strong text-xs text-primary">
          Consultor IA
        </Text>
      </View>

      <View className="flex-1 items-center justify-center gap-6 py-4">
        <Text className="max-w-xs rounded-xl border-2 border-b-4 border-border bg-card px-4 py-3 text-center font-label text-sm text-foreground">
          Oi! Eu sou o Fino. Em 4 perguntas rápidas vou conhecer sua realidade e
          montar seu plano!
        </Text>
        <FinoAvatar size={176} />
        <View className="max-w-xs gap-2">
          <Text
            accessibilityRole="header"
            className="text-center font-display text-2xl text-foreground"
          >
            Sua vida financeira no piloto automático
          </Text>
          <Text className="text-center font-label text-base text-muted-foreground">
            Orientação personalizada para sua renda, sua família e seus
            objetivos.
          </Text>
        </View>
      </View>

      <View className="gap-3">
        <Link href="/register" asChild>
          <Pressable className="min-h-12 flex-row items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3">
            <Text className="font-label-strong text-base text-primary-foreground">
              Começar agora
            </Text>
            <Ionicons
              name="arrow-forward"
              size={20}
              color={colors['primary-foreground']}
            />
          </Pressable>
        </Link>
        <Link href="/login" asChild>
          <Pressable className="min-h-12 items-center justify-center rounded-lg border-2 border-border px-4 py-3">
            <Text className="font-label-strong text-base text-primary">
              Já tenho uma conta
            </Text>
          </Pressable>
        </Link>
      </View>
    </ScrollView>
  )
}
