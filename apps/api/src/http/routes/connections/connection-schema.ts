import { z } from 'zod'

import { friendlyConnectionError } from '@/lib/pluggy/connection-error'
import type { Prisma } from '@/prisma/generated/client'

export const connectionSelect = {
  id: true,
  connectorName: true,
  status: true,
  consentExpiresAt: true,
  lastSyncedAt: true,
  lastError: true,
  accounts: {
    select: { id: true, name: true, type: true, balanceCents: true, creditLimitCents: true },
    // Contas do banco antes dos cartões (ordem do enum), depois pelo nome.
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
  },
} satisfies Prisma.ConnectionSelect

export const connectionSchema = z.object({
  id: z.uuid(),
  connectorName: z.string(),
  status: z.string(),
  consentExpiresAt: z.date().nullable(),
  lastSyncedAt: z.date().nullable(),
  lastError: z.string().nullable(),
  accounts: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      type: z.enum(['BANK', 'CREDIT', 'WALLET']),
      balanceCents: z.number().int(),
      creditLimitCents: z.number().int().nullable(),
    }),
  ),
})

/** O `lastError` do banco é o texto cru da Pluggy; quem lê a API vê a frase em português. */
export function serializeConnection<T extends { lastError: string | null }>(row: T): T {
  return { ...row, lastError: friendlyConnectionError(row.lastError) }
}
