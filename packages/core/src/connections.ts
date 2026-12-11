import type { Connection } from './http/connections'
import { daysBetween, todayInSaoPaulo } from './period'
import type { StatementFilters } from './statement-filters'
import type { IsoDate } from './types'

/** O que muda quando uma conexão é criada, renovada, revogada ou excluída. */
export const CONNECTION_QUERY_KEYS = [
  'connections',
  'accounts',
  'transactions',
  'cards',
  'dashboard',
  'investments',
  'debts',
] as const

const REVOKED = 'REVOKED'
const CONSENT_WARNING_DAYS = 30

const STATUS_LABELS: Record<string, string> = {
  UPDATED: 'Atualizada',
  UPDATING: 'Atualizando',
  OUTDATED: 'Desatualizada',
  LOGIN_ERROR: 'Erro de login',
  WAITING_USER_INPUT: 'Aguardando ação',
  [REVOKED]: 'Acesso revogado',
}

// Status em que a conexão parou e pede ação do usuário.
const PROBLEM_STATUSES = new Set([
  'LOGIN_ERROR',
  'OUTDATED',
  'WAITING_USER_INPUT',
])

export function connectionStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status
}

export function isConnectionProblem(status: string): boolean {
  return PROBLEM_STATUSES.has(status)
}

export function isRevoked(connection: Pick<Connection, 'status'>): boolean {
  return connection.status === REVOKED
}

export type ConsentTone = 'ok' | 'warning' | 'expired'

function brDate(iso: IsoDate): string {
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

/** Prazo da autorização no dia de São Paulo, com destaque a menos de 30 dias. */
export function consentInfo(
  expiresAt: string | null,
  now: Date,
): { text: string; tone: ConsentTone } | null {
  if (!expiresAt) return null
  const expiryDay = todayInSaoPaulo(new Date(expiresAt))
  const days = daysBetween(todayInSaoPaulo(now), expiryDay)
  if (days < 0) return { text: 'Autorização vencida', tone: 'expired' }
  const when = days === 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`
  return {
    text: `Vence ${when} (${brDate(expiryDay)})`,
    tone: days < CONSENT_WARNING_DAYS ? 'warning' : 'ok',
  }
}

/** Revogadas contam: os dados delas continuam no app. */
export function connectionsSummary(connections: Connection[]): {
  count: number
  balanceCents: number
  billsCents: number
} {
  let balanceCents = 0
  let billsCents = 0
  for (const account of connections.flatMap((c) => c.accounts)) {
    if (account.type === 'BANK') balanceCents += account.balanceCents
    if (account.type === 'CREDIT') billsCents += account.balanceCents
  }
  return { count: connections.length, balanceCents, billsCents }
}

/** O que a primeira sincronização traz: um ano das contas da conexão. */
export function recentImportFilters(
  accountIds: string[],
  today: IsoDate,
): StatementFilters {
  const [year, month, day] = today.split('-').map(Number)
  // 29/02 de um ano atrás cai em 01/03 (Date.UTC normaliza).
  const from = new Date(Date.UTC(year - 1, month - 1, day))
    .toISOString()
    .slice(0, 10)
  return {
    from,
    to: today,
    accountIds,
    page: 1,
    sort: { column: 'date', order: 'desc' },
  }
}
