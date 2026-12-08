import ky, { HTTPError, type KyInstance } from 'ky'

export interface SessionAdapter {
  getAccessToken(): string | undefined
  /** Renova e guarda o access token novo; lança HTTPError 400/401 se a sessão foi recusada. */
  refreshAccessToken(): Promise<string>
  onSessionEnded(): void
}

export interface ApiClientOptions {
  baseUrl: string
  credentials?: RequestCredentials
  isRefreshRequest: (url: URL) => boolean
  session: SessionAdapter
}

function withBearer(request: Request, token: string) {
  const headers = new Headers(request.headers)
  headers.set('Authorization', `Bearer ${token}`)
  return ky.retry({
    request: new Request(request, { headers }),
    code: 'TOKEN_REFRESHED',
  })
}

function isSessionRefused(error: unknown) {
  return (
    error instanceof HTTPError &&
    (error.response.status === 400 || error.response.status === 401)
  )
}

export function createApiClient({
  baseUrl,
  credentials,
  isRefreshRequest,
  session,
}: ApiClientOptions): KyInstance {
  let refreshPromise: Promise<string> | null = null

  // Falha de rede ou 5xx na renovação sobe do hook como o erro original. O ky
  // repetiria a requisição (GET repete em erro de rede), e a repetição, já sem
  // renovar, terminaria num 401 que a tela leria como sessão morta.
  const refreshFailures = new WeakSet<Error>()

  // Uma promise só, compartilhada: requisições em paralelo que recebem 401 ao
  // mesmo tempo (várias `useQuery` na mesma tela) não podem cada uma chamar a
  // renovação — cada rotação invalida o refresh token que a próxima ainda não
  // sabe que mudou.
  function refreshAccessToken() {
    if (!refreshPromise) {
      refreshPromise = session.refreshAccessToken().finally(() => {
        refreshPromise = null
      })
    }
    return refreshPromise
  }

  return ky.create({
    prefixUrl: baseUrl,
    credentials,
    retry: {
      shouldRetry: ({ error }) =>
        refreshFailures.has(error) ? false : undefined,
    },
    hooks: {
      beforeRequest: [
        (request) => {
          const token = session.getAccessToken()
          if (token) request.headers.set('Authorization', `Bearer ${token}`)
        },
      ],
      afterResponse: [
        async (request, _options, response, state) => {
          // Só renova quem mandou token: um 401 de requisição sem ele (login,
          // código de recuperação inválido) é erro da própria chamada.
          if (
            response.status === 401 &&
            !isRefreshRequest(new URL(request.url)) &&
            state.retryCount === 0 &&
            request.headers.has('Authorization')
          ) {
            const tokenBeforeRefresh = session.getAccessToken()
            try {
              const token = await refreshAccessToken()
              return withBearer(request, token)
            } catch (error) {
              // Outra aba pode ter renovado primeiro — o token guardado já
              // mudou embora esta aba não tenha feito a renovação (ela perdeu
              // a corrida: seu refresh token já tinha sido rotacionado). Usa o
              // que está guardado antes de desistir da sessão inteira.
              const tokenAfterFailure = session.getAccessToken()
              if (
                tokenAfterFailure &&
                tokenAfterFailure !== tokenBeforeRefresh
              ) {
                return withBearer(request, tokenAfterFailure)
              }
              // Só a recusa do refresh token encerra a sessão. Sem rede ou com
              // a API fora (5xx) ele ainda pode valer: o erro sobe para a tela.
              if (!isSessionRefused(error)) {
                if (error instanceof Error) refreshFailures.add(error)
                throw error
              }
              session.onSessionEnded()
            }
          }

          return response
        },
      ],
    },
  })
}

let configuredClient: KyInstance | null = null

export function configureApi(client: KyInstance): void {
  configuredClient = client
}

export function getApi(): KyInstance {
  if (!configuredClient) throw new Error('API client is not configured')
  return configuredClient
}
