import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'

interface BottomSheetProps {
  visible: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/** A sheet that slides up from the bottom; the title is its header. */
export function BottomSheet({
  visible,
  title,
  onClose,
  children,
}: BottomSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-black/50"
      >
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          className="flex-1"
          onPress={onClose}
        />
        <View className="max-h-[90%] rounded-t-2xl bg-background px-6 pt-4 pb-8">
          <View className="flex-row items-center justify-between pb-2">
            <Text
              accessibilityRole="header"
              className="flex-1 font-display text-xl text-foreground"
            >
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              hitSlop={8}
              onPress={onClose}
              className="min-h-11 justify-center px-2"
            >
              <Text className="font-label-strong text-sm text-primary">
                Fechar
              </Text>
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-4 pb-2"
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
