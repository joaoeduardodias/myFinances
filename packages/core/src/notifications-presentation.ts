import { formatDateTimeToDate } from './format'
import type { AppNotification, NotificationKind } from './http/notifications'
import { daysBetween, todayInSaoPaulo } from './period'

export type NotificationGroup = 'alerts' | 'goals'
export type NotificationSeverity = 'critical' | 'attention'
export type NotificationDestination = 'home' | 'planning' | 'advisor' | 'goals'
export type NotificationFilter = 'all' | 'alerts' | 'goals'

interface NotificationMeta {
  group: NotificationGroup
  severity: NotificationSeverity | null
  actionLabel: string
  destination: NotificationDestination
}

const META_BY_KIND: Record<NotificationKind, NotificationMeta> = {
  SPENDABLE_NEGATIVE: {
    group: 'alerts',
    severity: 'critical',
    actionLabel: 'Ver Início',
    destination: 'home',
  },
  CATEGORY_EXCEEDED: {
    group: 'alerts',
    severity: 'critical',
    actionLabel: 'Ajustar limite',
    destination: 'planning',
  },
  CATEGORY_WARNING: {
    group: 'alerts',
    severity: 'attention',
    actionLabel: 'Ver limite',
    destination: 'planning',
  },
  PURCHASE_AFFORDABLE: {
    group: 'alerts',
    severity: null,
    actionLabel: 'Ver no consultor',
    destination: 'advisor',
  },
  GOAL_REMINDER: {
    group: 'goals',
    severity: null,
    actionLabel: 'Ver metas',
    destination: 'goals',
  },
  GOAL_COMPLETED: {
    group: 'goals',
    severity: null,
    actionLabel: 'Ver metas',
    destination: 'goals',
  },
}

export function notificationMeta(kind: NotificationKind): NotificationMeta {
  return META_BY_KIND[kind]
}

export const NOTIFICATION_SEVERITY_LABELS: Record<
  NotificationSeverity,
  string
> = { critical: 'Crítico', attention: 'Atenção' }

export const NOTIFICATION_FILTER_LABELS: Record<NotificationFilter, string> = {
  all: 'Todas',
  alerts: 'Alertas',
  goals: 'Metas',
}

export const NOTIFICATIONS_QUERY_KEY = ['notifications'] as const

export function notificationFilterCounts(
  list: AppNotification[],
): Record<NotificationFilter, number> {
  const alerts = list.filter(
    (entry) => notificationMeta(entry.kind).group === 'alerts',
  ).length
  return { all: list.length, alerts, goals: list.length - alerts }
}

const SECTION_TITLES = ['Hoje', 'Ontem', 'Esta semana', 'Mais antigos'] as const

function sectionTitle(createdAt: string, now: Date): string {
  const days = daysBetween(
    todayInSaoPaulo(new Date(createdAt)),
    todayInSaoPaulo(now),
  )
  if (days <= 0) return SECTION_TITLES[0]
  if (days === 1) return SECTION_TITLES[1]
  if (days < 7) return SECTION_TITLES[2]
  return SECTION_TITLES[3]
}

export function notificationCenter(
  list: AppNotification[],
  filter: NotificationFilter,
  now: Date,
): {
  featured: AppNotification | null
  sections: {
    title: (typeof SECTION_TITLES)[number]
    items: AppNotification[]
  }[]
} {
  const visible =
    filter === 'all'
      ? list
      : list.filter((entry) => notificationMeta(entry.kind).group === filter)

  // The list arrives newest first, so the first match is the most recent.
  const featured =
    filter === 'goals'
      ? null
      : (visible.find(
          (entry) =>
            !entry.read && notificationMeta(entry.kind).severity === 'critical',
        ) ?? null)

  const sections = SECTION_TITLES.map((title) => ({
    title,
    items: visible.filter(
      (entry) =>
        entry !== featured && sectionTitle(entry.createdAt, now) === title,
    ),
  })).filter((section) => section.items.length > 0)

  return { featured, sections }
}

export function notificationTimeLabel(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'Agora mesmo'
  if (minutes < 60) return `Há ${minutes} min`
  if (todayInSaoPaulo(new Date(iso)) === todayInSaoPaulo(now)) {
    return `Há ${Math.floor(minutes / 60)} h`
  }
  return formatDateTimeToDate(iso)
}
