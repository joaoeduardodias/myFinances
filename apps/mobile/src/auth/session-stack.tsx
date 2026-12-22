import { Stack } from 'expo-router'
import { ActivityIndicator, Text, View } from 'react-native'

import { SubmitButton } from '@/components/submit-button'
import { useAppLock } from '@/lock/app-lock'
import { LockScreen } from '@/lock/lock-screen'
import { useAuth } from './auth-provider'

function ServerUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background px-6">
      <Text
        accessibilityRole="alert"
        className="text-center font-display text-xl text-foreground"
      >
        Não foi possível conectar ao servidor.
      </Text>
      <Text className="text-center font-label text-base text-muted-foreground">
        Confira sua internet e tente de novo. Sua sessão continua guardada.
      </Text>
      <SubmitButton label="Tentar de novo" onPress={onRetry} />
    </View>
  )
}

/** Portão de sessão: sem sessão só o grupo `(auth)` existe; com ela, o app. */
export function SessionStack() {
  const { status, retry } = useAuth()
  const { locked, covered } = useAppLock()

  if (status === 'restoring') {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator accessibilityLabel="Carregando" />
      </View>
    )
  }

  if (status === 'unavailable') return <ServerUnavailable onRetry={retry} />

  const signedIn = status === 'signedIn'
  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="connections" />
          <Stack.Screen name="cards" />
          <Stack.Screen name="card/[id]" />
          <Stack.Screen name="recurring" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="payslips" />
          <Stack.Screen name="payslip/[id]" />
          <Stack.Screen name="recurrence/[id]" />
          <Stack.Screen name="recurrence-form" />
          <Stack.Screen name="holdings" />
          <Stack.Screen name="planning" />
          <Stack.Screen name="report" />
          <Stack.Screen name="goal-new" />
          <Stack.Screen name="goal/[id]" />
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
      {signedIn && (locked || covered) ? <LockScreen /> : null}
    </>
  )
}
