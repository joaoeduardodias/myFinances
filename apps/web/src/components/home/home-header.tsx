import { formatTimeAgo, greeting } from '@myfinances/core'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'

import { HideValuesToggle } from '@/components/hide-values'
import { Button } from '@/components/ui/button'
import { getProfile } from '@/http/auth'
import { type Connection, listConnections } from '@/http/connections'

function latestSync(connections: Connection[]): string | null {
  const times = connections.flatMap((c) =>
    c.lastSyncedAt ? [c.lastSyncedAt] : [],
  )
  if (times.length === 0) return null
  return times.reduce((latest, t) => (t > latest ? t : latest))
}

function ConnectionStatus({ connections }: { connections: Connection[] }) {
  const linkClass = 'font-medium underline underline-offset-4'

  if (connections.some((c) => c.lastError)) {
    return (
      <Link
        to="/conexoes"
        className={`${linkClass} text-attention inline-flex items-center gap-1.5 text-sm`}
      >
        <TriangleAlert className="size-4" aria-hidden />
        Uma conexão precisa de atenção
      </Link>
    )
  }
  if (connections.length === 0) {
    return (
      <Link to="/conexoes" className={`${linkClass} text-sm`}>
        Nenhuma conta conectada
      </Link>
    )
  }
  const synced = latestSync(connections)
  const count = `${connections.length} ${connections.length === 1 ? 'conta conectada' : 'contas conectadas'} via Pluggy`
  return (
    <p className="text-muted-foreground text-sm">
      {synced
        ? `${count} · sincronizado ${formatTimeAgo(synced, new Date())}`
        : count}
    </p>
  )
}

export function HomeHeader({
  syncing,
  onSync,
}: {
  syncing: boolean
  onSync: () => void
}) {
  const profile = useQuery({ queryKey: ['profile'], queryFn: getProfile })
  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: listConnections,
  })
  const firstName = profile.data?.user.name.trim().split(/\s+/)[0]
  const salutation = greeting(new Date())

  return (
    <header className="flex items-start justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {firstName ? `${salutation}, ${firstName}` : salutation}
        </h1>
        {connections.data && (
          <ConnectionStatus connections={connections.data} />
        )}
      </div>
      <div className="flex items-center gap-1">
        <HideValuesToggle />
        <Button variant="outline" size="sm" disabled={syncing} onClick={onSync}>
          <RefreshCw className={syncing ? 'animate-spin' : ''} aria-hidden />
          Sincronizar
        </Button>
      </div>
    </header>
  )
}
