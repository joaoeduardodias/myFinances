import { useEffect } from 'react'
import { Modal, Pressable, Text, View } from 'react-native'

import { useAuth } from '@/auth/auth-provider'
import { SubmitButton } from '@/components/submit-button'
import { useAppLock } from './app-lock'

/**
 * Covers the whole app while locked or away; the stack below stays mounted.
 * A Modal of its own: bottom sheets are Modals too (another window on Android,
 * another view controller on iOS) and a plain View would sit under them. It
 * also keeps the Android back button and screen readers off the app behind.
 */
export function LockScreen() {
  const { enabled, locked, unlock } = useAppLock()
  const { signOut } = useAuth()
  const asking = enabled && locked

  // One automatic prompt per lock: after a cancel, only the button asks again.
  useEffect(() => {
    if (asking) void unlock()
  }, [asking, unlock])

  return (
    <Modal
      testID="app-lock-cover"
      visible
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => {}}
    >
      <View className="flex-1 bg-background">
        {/* Before the preference is read, or while away, only the cover. */}
        {asking ? (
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
    </Modal>
  )
}
