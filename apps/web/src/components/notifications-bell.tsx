import {
  NOTIFICATIONS_QUERY_KEY,
  notificationTimeLabel,
} from '@myfinances/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BellIcon, BellRingIcon, CheckCheckIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { getNotifications, markNotificationsRead } from '@/http/notifications'
import { enablePush, isPushSupported, resyncPush } from '@/lib/push'
import { cn } from '@/lib/utils'

const RECENT_LIMIT = 5

export function NotificationsBell() {
  const queryClient = useQueryClient()
  const { data } = useQuery({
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

  // null = ainda não sabe; o botão de ativar só aparece com `false`.
  const [pushActive, setPushActive] = useState<boolean | null>(null)
  const pushSupported = isPushSupported()

  useEffect(() => {
    if (!pushSupported) return
    resyncPush()
      .then(setPushActive)
      .catch(() => setPushActive(false))
    // O service worker avisa quando chega push com a aba aberta.
    const onMessage = () =>
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY })
    const { serviceWorker } = navigator
    serviceWorker.addEventListener('message', onMessage)
    return () => serviceWorker.removeEventListener('message', onMessage)
  }, [pushSupported, queryClient])

  async function handleEnablePush() {
    try {
      const result = await enablePush()
      if (result === 'enabled') {
        setPushActive(true)
        toast.success('Avisos ativados neste navegador.')
      } else if (result === 'denied') {
        toast.error('O navegador bloqueou as notificações.')
      } else {
        toast.error('Notificações do navegador indisponíveis no servidor.')
      }
    } catch {
      toast.error('Não foi possível ativar as notificações.')
    }
  }

  const unreadCount = data?.unreadCount ?? 0
  const notifications = (data?.notifications ?? []).slice(0, RECENT_LIMIT)
  const now = new Date()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={
            unreadCount > 0 ? `Avisos (${unreadCount} não lidos)` : 'Avisos'
          }
          className="relative"
        >
          <BellIcon className="size-4" />
          {unreadCount > 0 && (
            <span
              data-testid="notifications-badge"
              className="bg-destructive dark:bg-destructive/60 absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-4 font-medium text-white"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        {notifications.length === 0 ? (
          <p className="text-muted-foreground p-4 text-sm">Nenhum aviso.</p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {notifications.map((n) => (
              <li
                key={n.id}
                className={cn(
                  'space-y-0.5 p-3 text-sm',
                  !n.read && 'bg-accent',
                )}
              >
                <p className={cn(!n.read && 'font-semibold')}>{n.title}</p>
                <p className="text-muted-foreground">{n.body}</p>
                <p className="text-muted-foreground text-xs">
                  {notificationTimeLabel(n.createdAt, now)}
                </p>
              </li>
            ))}
          </ul>
        )}
        {unreadCount > 0 && (
          <DropdownMenuItem
            className="rounded-none border-t p-3"
            disabled={markRead.isPending}
            onSelect={(event) => {
              event.preventDefault()
              markRead.mutate()
            }}
          >
            <CheckCheckIcon />
            Marcar lidas
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild className="rounded-none border-t p-3">
          <Link to="/avisos">Ver todos</Link>
        </DropdownMenuItem>
        {pushActive === false && (
          <DropdownMenuItem
            className="rounded-none border-t p-3"
            onSelect={handleEnablePush}
          >
            <BellRingIcon />
            Receber avisos no navegador
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
