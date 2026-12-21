import Ionicons from '@expo/vector-icons/Ionicons'
import { formatTimeAgo, greeting } from '@myfinances/core'
import { getProfile } from '@myfinances/core/http/auth'
import {
  type Connection,
  listConnections,
} from '@myfinances/core/http/connections'
import { themes } from '@myfinances/tokens'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'

import { HideValuesToggle } from '@/components/hide-values'
import { useTheme } from '@/theme/theme-provider'
import { NotificationsBell } from './notifications-bell'

function latestSync(connections: Connection[]): string | null {
  const times = connections.flatMap((c) =>
    c.lastSyncedAt ? [c.lastSyncedAt] : [],
  )
  if (times.length === 0) return null
  return times.reduce((latest, t) => (t > latest ? t : latest))
}

function ConnectionStatus({ connections }: { connections: Connection[] }) {
  if (connections.some((c) => c.lastError)) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Uma conexão precisa de atenção"
        onPress={() => router.push('/connections')}
      >
        <Text className="font-label-strong text-sm text-attention underline">
          Uma conexão precisa de atenção
        </Text>
      </Pressable>
    )
  }
  if (connections.length === 0) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Nenhuma conta conectada"
        onPress={() => router.push('/connections')}
      >
        <Text className="font-label text-sm text-muted-foreground underline">
          Nenhuma conta conectada
        </Text>
      </Pressable>
    )
  }
  const synced = latestSync(connections)
  const count = `${connections.length} ${connections.length === 1 ? 'conta conectada' : 'contas conectadas'} via Pluggy`
  return (
    <Text className="font-label text-sm text-muted-foreground">
      {synced
        ? `${count} · sincronizado ${formatTimeAgo(synced, new Date())}`
        : count}
    </Text>
  )
}

export function HomeHeader({
  syncing,
  onSync,
}: {
  syncing: boolean
  onSync: () => void
}) {
  const { resolved } = useTheme()
  const profile = useQuery({ queryKey: ['profile'], queryFn: getProfile })
  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: listConnections,
  })
  const firstName = profile.data?.user.name.trim().split(/\s+/)[0]
  const salutation = greeting(new Date())

  return (
    <View className="flex-row items-start justify-between gap-3">
      <View className="flex-1 gap-1">
        <Text
          accessibilityRole="header"
          className="font-display text-2xl text-foreground"
        >
          {firstName ? `${salutation}, ${firstName}` : salutation}
        </Text>
        {connections.data ? (
          <ConnectionStatus connections={connections.data} />
        ) : null}
      </View>
      <View className="flex-row items-center">
        <HideValuesToggle />
        <NotificationsBell />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sincronizar"
          accessibilityState={{ disabled: syncing, busy: syncing }}
          disabled={syncing}
          onPress={onSync}
          hitSlop={8}
          className="size-11 items-center justify-center rounded-full disabled:opacity-50"
        >
          <Ionicons
            name="sync-outline"
            size={22}
            color={themes[resolved].foreground}
          />
        </Pressable>
      </View>
    </View>
  )
}
