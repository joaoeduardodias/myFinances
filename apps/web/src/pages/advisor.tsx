import { useQuery } from '@tanstack/react-query'

import { AdvisorChat } from '@/components/advisor-chat'
import { getAdvisor } from '@/http/advisor'

export function AdvisorPage() {
  const { data, isError } = useQuery({
    queryKey: ['advisor'],
    queryFn: getAdvisor,
  })

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">Consultor</h1>
      {data ? (
        <AdvisorChat data={data} />
      ) : (
        <p role="status" className="text-muted-foreground">
          {isError ? 'Não foi possível carregar o consultor.' : 'Carregando...'}
        </p>
      )}
    </div>
  )
}
