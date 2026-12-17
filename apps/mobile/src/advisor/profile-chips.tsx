import { adviceStyleLabel, familyLabel } from '@myfinances/core'
import type { AdvisorProfile } from '@myfinances/core/http/advisor'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'

function Chip({ children }: { children: string }) {
  return (
    <Text className="rounded-full bg-muted px-3 py-1.5 font-label text-sm text-foreground">
      {children}
    </Text>
  )
}

/** The profile comes from the onboarding; "Ajustar" opens its Família step. */
export function ProfileChips({ profile }: { profile: AdvisorProfile }) {
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <Chip>{familyLabel(profile.dependents)}</Chip>
      {profile.adviceStyle ? (
        <Chip>{adviceStyleLabel(profile.adviceStyle)}</Chip>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ajustar"
        onPress={() => router.push('/onboarding?step=2')}
        className="min-h-11 justify-center px-2"
      >
        <Text className="font-label-strong text-sm text-primary">Ajustar</Text>
      </Pressable>
    </View>
  )
}
