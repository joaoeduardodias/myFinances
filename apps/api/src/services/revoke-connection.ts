import { PluggyNotFoundError, pluggy } from '@/lib/pluggy/client'
import { prisma } from '@/lib/prisma'

/** Status nosso (não da Pluggy): o item foi apagado lá e a conexão não sincroniza mais. */
export const REVOKED_STATUS = 'REVOKED'

/**
 * Corta o acesso ao banco apagando o item na Pluggy; o que já foi importado
 * fica. Item que a Pluggy não conhece já está sem acesso. Se a Pluggy falhar,
 * o erro sobe e nada muda aqui, para ninguém achar que o acesso foi cortado.
 */
export async function revokeConnection(connection: {
  id: string
  pluggyItemId: string
  status: string
}): Promise<void> {
  if (connection.status === REVOKED_STATUS) return
  try {
    await pluggy.deleteItem(connection.pluggyItemId)
  } catch (error) {
    if (!(error instanceof PluggyNotFoundError)) throw error
  }
  await prisma.connection.update({
    where: { id: connection.id },
    data: { status: REVOKED_STATUS, lastError: null },
  })
}
