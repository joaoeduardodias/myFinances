import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

import { GoalForm } from '@/components/goals/goal-form'
import { invalidateGoals } from '@/components/goals/goal-utils'
import { Card } from '@/components/ui/card'
import { createGoal } from '@/http/goals'

export function GoalNewPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <Link
        to="/metas"
        className="text-muted-foreground flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Metas
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Nova meta</h1>
        <p className="text-muted-foreground text-sm">
          O app calcula quando você chega e quanto guardar por mês. Ele só
          acompanha: não move dinheiro.
        </p>
      </div>
      <Card className="px-6 py-5">
        <GoalForm
          submitLabel="Criar meta"
          onSubmit={async (input) => {
            const { id } = await createGoal(input)
            await invalidateGoals(queryClient)
            navigate(`/metas/${id}`)
          }}
        />
      </Card>
    </div>
  )
}
