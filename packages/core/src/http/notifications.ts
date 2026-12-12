import { getApi } from './client'

export type NotificationKind =
  | 'SPENDABLE_NEGATIVE'
  | 'CATEGORY_WARNING'
  | 'CATEGORY_EXCEEDED'
  | 'PURCHASE_AFFORDABLE'
  | 'GOAL_REMINDER'
  | 'GOAL_COMPLETED'

export interface AppNotification {
  id: string
  kind: NotificationKind
  title: string
  body: string
  createdAt: string
  read: boolean
}

export interface NotificationList {
  unreadCount: number
  notifications: AppNotification[]
}

export function getNotifications() {
  return getApi().get('notifications').json<NotificationList>()
}

export async function markNotificationsRead() {
  await getApi().post('notifications/read')
}
