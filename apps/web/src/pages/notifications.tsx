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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  type AppNotification,
  getNotifications,
  markNotificationsRead,
} from '@/http/notifications'
import { cn } from '@/lib/utils'

const DESTINATION_PATHS: Record<NotificationDestination, string> = {
  home: '/',
  planning: '/planejamento',
  advisor: '/consultor',
  goals: '/metas',
}

const FILTERS: NotificationFilter[] = ['all', 'alerts', 'goals']

function NotificationBadges({
  notification,
}: {
  notification: AppNotification
}) {
  const { severity } = notificationMeta(notification.kind)
  return (
    <>
      {severity && (
        <Badge variant={severity === 'critical' ? 'destructive' : 'secondary'}>
          {NOTIFICATION_SEVERITY_LABELS[severity]}
        </Badge>
      )}
      {!notification.read && <Badge variant="outline">Nova</Badge>}
    </>
  )
}

function NotificationAction({
  notification,
}: {
  notification: AppNotification
}) {
  const { actionLabel, destination } = notificationMeta(notification.kind)
  return (
    <Button asChild variant="outline" size="sm">
      <Link to={DESTINATION_PATHS[destination]}>{actionLabel}</Link>
    </Button>
  )
}

function NotificationItem({
  notification,
  now,
}: {
  notification: AppNotification
  now: Date
}) {
  return (
    <li
      className={cn(
        'flex flex-col gap-2 rounded-lg border p-4',
        !notification.read && 'bg-accent',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className={cn('text-sm', !notification.read && 'font-semibold')}>
          {notification.title}
        </p>
        <NotificationBadges notification={notification} />
      </div>
      <p className="text-muted-foreground text-sm">{notification.body}</p>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {notificationTimeLabel(notification.createdAt, now)}
        </span>
        <NotificationAction notification={notification} />
      </div>
    </li>
  )
}

export function NotificationsPage() {
  const queryClient = useQueryClient()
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
    onError: () => toast.error('Não foi possível marcar os avisos como lidos.'),
  })

  const now = new Date()
  const notifications = data?.notifications ?? []
  const counts = notificationFilterCounts(notifications)
  const { featured, sections } = notificationCenter(notifications, filter, now)
  const canMarkRead = (data?.unreadCount ?? 0) > 0 && !markRead.isPending

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Avisos</h1>
        <Button
          variant="outline"
          size="sm"
          disabled={!canMarkRead}
          onClick={() => markRead.mutate()}
        >
          Marcar lidas
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((option) => (
          <Button
            key={option}
            size="sm"
            variant={filter === option ? 'default' : 'outline'}
            aria-pressed={filter === option}
            onClick={() => setFilter(option)}
          >
            {`${NOTIFICATION_FILTER_LABELS[option]} (${counts[option]})`}
          </Button>
        ))}
      </div>

      {isPending && <Skeleton className="h-32 w-full" />}

      {isError && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-destructive text-sm">
            Não foi possível carregar os avisos.
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}

      {data && !featured && sections.length === 0 && (
        <p className="text-muted-foreground text-sm">Nenhum aviso por aqui.</p>
      )}

      {featured && (
        <article className="border-destructive/50 bg-accent flex flex-col gap-2 rounded-lg border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">{featured.title}</h2>
            <NotificationBadges notification={featured} />
          </div>
          <p className="text-muted-foreground text-sm">{featured.body}</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground text-xs">
              {notificationTimeLabel(featured.createdAt, now)}
            </span>
            <NotificationAction notification={featured} />
          </div>
        </article>
      )}

      {sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-2">
          <h2 className="text-muted-foreground text-sm font-medium">
            {section.title}
          </h2>
          <ul className="flex flex-col gap-2">
            {section.items.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                now={now}
              />
            ))}
          </ul>
        </section>
      ))}

      <Link
        to="/planejamento"
        className="text-muted-foreground text-sm underline"
      >
        Gerenciar limites
      </Link>
    </div>
  )
}
