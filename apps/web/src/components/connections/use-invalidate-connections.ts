import { CONNECTION_QUERY_KEYS } from '@myfinances/core'
import { useQueryClient } from '@tanstack/react-query'

/** Tudo o que muda quando uma conexão é criada, renovada, revogada ou sincronizada. */
export function useInvalidateConnections() {
  const queryClient = useQueryClient()
  return (extraKeys: string[] = []) =>
    Promise.all(
      [...CONNECTION_QUERY_KEYS, ...extraKeys].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    )
}
