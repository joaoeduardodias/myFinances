import { PluggyError } from '@/lib/pluggy/client'
import { friendlyConnectionError, PLUGGY_GENERIC_ERROR_MESSAGE } from '@/lib/pluggy/connection-error'

import { BadGatewayError } from '../_errors/bad-gateway-error'

/** Resposta da Pluggy com erro, ou a Pluggy nem respondeu (rede). */
function isPluggyFailure(error: unknown): error is Error {
  return (
    error instanceof PluggyError ||
    (error instanceof TypeError && error.message === 'fetch failed')
  )
}

/** Falha da Pluggy vira 502 com a frase em português; o resto segue como veio. */
export function asPluggyHttpError(error: unknown): unknown {
  if (!isPluggyFailure(error)) return error
  return new BadGatewayError(friendlyConnectionError(error.message) ?? PLUGGY_GENERIC_ERROR_MESSAGE)
}
