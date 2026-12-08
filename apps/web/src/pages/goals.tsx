import { useQuery } from '@tanstack/react-query'

import { AdvisorGoals } from '@/components/advisor-goals'
import { getAdvisor } from '@/http/advisor'

export function GoalsPage() {
  const { data, isError } = useQuery({
    queryKey: ['advisor'],
    queryFn: getAdvisor,
  })

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">Metas</h1>
      {data ? (
        <AdvisorGoals goals={data.goals} />
      ) : (
        <p role="status" className="text-muted-foreground">
          {isError ? 'Não foi possível carregar as metas.' : 'Carregando...'}
        </p>
      )}
    </div>
  )
}
