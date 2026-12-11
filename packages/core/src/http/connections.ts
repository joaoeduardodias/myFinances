import { getApi } from './client'

/**
 * Adicionar e sincronizar esperam a API ler até um ano da Pluggy; os 10 s
 * padrão do ky cortariam no meio uma sincronização que está dando certo.
 */
export const PLUGGY_SYNC_TIMEOUT_MS = 120_000

export interface ConnectionAccount {
  id: string
  name: string
  type: 'BANK' | 'CREDIT' | 'WALLET'
  /** Em cartão, positivo é o valor devido. */
  balanceCents: number
  creditLimitCents: number | null
}

export interface Connection {
  id: string
  connectorName: string
  /** Status da Pluggy, ou 'REVOKED' quando o acesso foi revogado aqui. */
  status: string
  consentExpiresAt: string | null
  lastSyncedAt: string | null
  lastError: string | null
  accounts: ConnectionAccount[]
}

export async function listConnections() {
  const { connections } = await getApi()
    .get('connections')
    .json<{ connections: Connection[] }>()
  return connections
}

export interface ConnectToken {
  accessToken: string
  connectorId: number
  /** Só ao renovar: vai para o `updateItem` do widget. */
  itemId?: string
}

/** Com `connectionId`, o token abre o widget sobre a mesma conexão (renovar). */
export async function createConnectToken(connectionId?: string) {
  return getApi()
    .post('connections/connect-token', {
      json: connectionId ? { connectionId } : {},
    })
    .json<ConnectToken>()
}

export async function createConnection(itemId: string) {
  const { connection } = await getApi()
    .post('connections', {
      json: { itemId },
      timeout: PLUGGY_SYNC_TIMEOUT_MS,
    })
    .json<{ connection: Connection }>()
  return connection
}

export async function syncConnection(id: string) {
  await getApi().post(`connections/${id}/sync`, {
    timeout: PLUGGY_SYNC_TIMEOUT_MS,
  })
}

export async function deleteConnection(id: string) {
  await getApi().delete(`connections/${id}`)
}

/** Corta o acesso na Pluggy; o histórico fica. */
export async function revokeConnection(id: string) {
  await getApi().post(`connections/${id}/revoke`)
}
