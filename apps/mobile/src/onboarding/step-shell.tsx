import Ionicons from '@expo/vector-icons/Ionicons'
import { themes } from '@myfinances/tokens'
import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { useTheme } from '@/theme/theme-provider'

import { FinoAvatar } from './fino-avatar'

interface StepShellProps {
  stepNumber: number
  stepCount: number
  title: string
  onBack: () => void
  children: ReactNode
  footer: ReactNode
}

/** Header with progress, Fino and the question; the answers; the call to action at the bottom. */
export function StepShell({
  stepNumber,
  stepCount,
  title,
  onBack,
  children,
  footer,
}: StepShellProps) {
  const colors = themes[useTheme().resolved]
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-background"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow justify-between gap-6 px-5 pb-8 pt-12"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-6">
          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              onPress={onBack}
              className="size-11 items-center justify-center rounded-full"
            >
              <Ionicons
                name="arrow-back"
                size={22}
                color={colors['muted-foreground']}
              />
            </Pressable>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Progresso das perguntas"
              accessibilityValue={{ min: 1, max: stepCount, now: stepNumber }}
              className="h-3.5 flex-1 overflow-hidden rounded-full bg-muted"
            >
              <View
                className="h-full rounded-full bg-primary"
                style={{ width: `${(stepNumber / stepCount) * 100}%` }}
              />
            </View>
            <Text className="font-label-strong text-sm text-muted-foreground">
              {`${stepNumber} de ${stepCount}`}
            </Text>
          </View>
          <View className="flex-row items-center gap-4">
            <FinoAvatar />
            <Text
              accessibilityRole="header"
              className="flex-1 font-display text-2xl text-foreground"
            >
              {title}
            </Text>
          </View>
          {children}
        </View>
        <View className="gap-3">{footer}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
