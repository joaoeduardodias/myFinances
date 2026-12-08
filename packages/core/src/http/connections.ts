import { getApi } from './client'

/**
 * Adicionar e sincronizar esperam a API ler até um ano da Pluggy; os 10 s
 * padrão do ky cortariam no meio uma sincronização que está dando certo.
 */
export const PLUGGY_SYNC_TIMEOUT_MS = 120_000

export interface Connection {
  id: string
  connectorName: string
  status: string
  consentExpiresAt: string | null
  lastSyncedAt: string | null
  lastError: string | null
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
}

export async function createConnectToken() {
  return getApi().post('connections/connect-token').json<ConnectToken>()
}

export async function createConnection(itemId: string) {
  await getApi().post('connections', {
    json: { itemId },
    timeout: PLUGGY_SYNC_TIMEOUT_MS,
  })
}

export async function syncConnection(id: string) {
  await getApi().post(`connections/${id}/sync`, {
    timeout: PLUGGY_SYNC_TIMEOUT_MS,
  })
}

export async function deleteConnection(id: string) {
  await getApi().delete(`connections/${id}`)
}
