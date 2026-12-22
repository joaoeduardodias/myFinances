import { useEffect } from 'react'
import { Pressable, Text, View } from 'react-native'

import { useAuth } from '@/auth/auth-provider'
import { SubmitButton } from '@/components/submit-button'
import { useAppLock } from './app-lock'

/** Covers the whole app while locked; the stack below stays mounted. */
export function LockScreen() {
  const { enabled, unlock } = useAppLock()
  const { signOut } = useAuth()

  // One automatic prompt per lock: after a cancel, only the button asks again.
  useEffect(() => {
    if (enabled) void unlock()
  }, [enabled, unlock])

  return (
    // accessibilityViewIsModal: screen readers must not reach the app behind it.
    <View accessibilityViewIsModal className="absolute inset-0 bg-background">
      {/* Before the preference is read there is only the cover. */}
      {enabled ? (
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text
            accessibilityRole="header"
            className="text-center font-display text-2xl text-foreground"
          >
            FINORA bloqueado
          </Text>
          <Text className="text-center font-label text-base text-muted-foreground">
            Desbloqueie para ver suas finanças.
          </Text>
          <View className="w-full gap-3">
            <SubmitButton label="Desbloquear" onPress={() => void unlock()} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sair"
              onPress={() => void signOut()}
              className="min-h-12 items-center justify-center rounded-lg border border-border px-4"
            >
              <Text className="font-label-strong text-base text-foreground">
                Sair
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  )
}
