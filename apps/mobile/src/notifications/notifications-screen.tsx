import {
  NOTIFICATION_FILTER_LABELS,
  NOTIFICATION_SEVERITY_LABELS,
  NOTIFICATIONS_QUERY_KEY,
  type NotificationDestination,
  type NotificationFilter,
  notificationCenter,
  notificationFilterCounts,
  notificationMeta,
  notificationTimeLabel,
} from '@myfinances/core'
import {
  type AppNotification,
  getNotifications,
  markNotificationsRead,
} from '@myfinances/core/http/notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type Href, router } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'

const DESTINATION_PATHS: Record<NotificationDestination, Href> = {
  home: '/',
  planning: '/planning',
  advisor: '/advisor',
  goals: '/goals',
}

const FILTERS: NotificationFilter[] = ['all', 'alerts', 'goals']

function Badge({ label, tone }: { label: string; tone: 'critical' | 'plain' }) {
  return (
    <View
      className={`rounded-full border px-2 py-0.5 ${tone === 'critical' ? 'border-destructive' : 'border-border'}`}
    >
      <Text
        className={`font-label text-xs ${tone === 'critical' ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {label}
      </Text>
    </View>
  )
}

function NotificationBadges({
  notification,
}: {
  notification: AppNotification
}) {
  const { severity } = notificationMeta(notification.kind)
  return (
    <>
      {severity ? (
        <Badge
          label={NOTIFICATION_SEVERITY_LABELS[severity]}
          tone={severity === 'critical' ? 'critical' : 'plain'}
        />
      ) : null}
      {notification.read ? null : <Badge label="Nova" tone="plain" />}
    </>
  )
}

function NotificationCard({
  notification,
  now,
  featured = false,
}: {
  notification: AppNotification
  now: Date
  featured?: boolean
}) {
  const { actionLabel, destination } = notificationMeta(notification.kind)
  return (
    <View
      className={`gap-2 rounded-lg border p-4 ${featured ? 'border-destructive bg-card' : `border-border ${notification.read ? 'bg-card' : 'bg-muted'}`}`}
    >
      <View className="flex-row flex-wrap items-center gap-2">
        <Text
          className={`flex-shrink text-foreground ${featured || !notification.read ? 'font-label-strong' : 'font-label'} ${featured ? 'text-base' : 'text-sm'}`}
        >
          {notification.title}
        </Text>
        <NotificationBadges notification={notification} />
      </View>
      <Text className="font-label text-sm text-muted-foreground">
        {notification.body}
      </Text>
      <View className="flex-row items-center justify-between gap-2">
        <Text className="font-label text-xs text-muted-foreground">
          {notificationTimeLabel(notification.createdAt, now)}
        </Text>
        <ActionButton
          label={actionLabel}
          onPress={() => router.push(DESTINATION_PATHS[destination])}
        />
      </View>
    </View>
  )
}

function FilterPills({
  filter,
  counts,
  onChange,
}: {
  filter: NotificationFilter
  counts: Record<NotificationFilter, number>
  onChange: (filter: NotificationFilter) => void
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="flex-row gap-2">
        {FILTERS.map((option) => {
          const selected = option === filter
          const label = `${NOTIFICATION_FILTER_LABELS[option]} (${counts[option]})`
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => onChange(option)}
              className={`min-h-11 justify-center rounded-full border px-4 ${selected ? 'border-primary bg-primary' : 'border-border bg-card'}`}
            >
              <Text
                className={`font-label text-sm ${selected ? 'text-primary-foreground' : 'text-foreground'}`}
              >
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </ScrollView>
  )
}

export function NotificationsScreen() {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<NotificationFilter>('all')
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: getNotifications,
    refetchInterval: 60_000,
  })
  const markRead = useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY }),
    onError: () =>
      Alert.alert('Avisos', 'Não foi possível marcar os avisos como lidos.'),
  })

  async function refresh() {
    setRefreshing(true)
    try {
      await queryClient.refetchQueries({ queryKey: NOTIFICATIONS_QUERY_KEY })
    } finally {
      setRefreshing(false)
    }
  }

  const now = new Date()
  const notifications = data?.notifications ?? []
  const counts = notificationFilterCounts(notifications)
  const { featured, sections } = notificationCenter(notifications, filter, now)
  const canMarkRead = (data?.unreadCount ?? 0) > 0 && !markRead.isPending

  return (
    <ScrollView
      testID="notifications-scroll"
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <View className="gap-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          hitSlop={8}
          onPress={() => router.back()}
          className="min-h-11 justify-center self-start"
        >
          <Text className="font-label-strong text-sm text-primary">Voltar</Text>
        </Pressable>
        <View className="flex-row items-center justify-between gap-2">
          <Text
            accessibilityRole="header"
            className="font-display text-2xl text-foreground"
          >
            Avisos
          </Text>
          <ActionButton
            label="Marcar lidas"
            disabled={!canMarkRead}
            onPress={() => markRead.mutate()}
          />
        </View>
      </View>

      <FilterPills filter={filter} counts={counts} onChange={setFilter} />

      {isPending ? <ActivityIndicator accessibilityLabel="Carregando" /> : null}
      {isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar os avisos.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}

      {data && !featured && sections.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhum aviso por aqui.
        </Text>
      ) : null}

      {featured ? (
        <NotificationCard notification={featured} now={now} featured />
      ) : null}

      {sections.map((section) => (
        <View key={section.title} className="gap-2">
          <Text
            accessibilityRole="header"
            className="font-label-strong text-sm text-muted-foreground"
          >
            {section.title}
          </Text>
          {section.items.map((notification) => (
            <NotificationCard
              key={notification.id}
              notification={notification}
              now={now}
            />
          ))}
        </View>
      ))}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Gerenciar limites"
        onPress={() => router.push('/planning')}
        className="min-h-11 justify-center self-start"
      >
        <Text className="font-label text-sm text-muted-foreground underline">
          Gerenciar limites
        </Text>
      </Pressable>
    </ScrollView>
  )
}
