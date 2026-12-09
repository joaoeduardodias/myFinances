import type { ReactNode } from 'react'
import { Text, View } from 'react-native'

export function SectionTitle({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
    >
      {children}
    </Text>
  )
}

/** Surface shared by the Home sections. */
export function SectionCard({
  testID,
  children,
}: {
  testID: string
  children: ReactNode
}) {
  return (
    <View
      testID={testID}
      className="gap-4 rounded-xl border border-border bg-card p-5"
    >
      {children}
    </View>
  )
}
