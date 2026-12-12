import type { GoalCategory } from '@myfinances/core/http/goals'
import { type QueryClient, useQuery } from '@tanstack/react-query'
import {
  Car,
  type LucideIcon,
  Plane,
  Shapes,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'

import { listGoals } from '@/http/goals'

export const GOAL_CATEGORY_ICONS: Record<GoalCategory, LucideIcon> = {
  TRAVEL: Plane,
  RESERVE: ShieldCheck,
  ASSETS: Car,
  INVESTMENTS: TrendingUp,
  OTHER: Shapes,
}

const percentFormat = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
})

export const percentText = (value: number) => `${percentFormat.format(value)}%`

/** Cents as the text a money input accepts ("1600,00"). */
export const centsToInput = (cents: number) =>
  (cents / 100).toFixed(2).replace('.', ',')

/** The goals list carries the free surplus the screens compare deposits with. */
export const useGoalsList = () =>
  useQuery({ queryKey: ['goals'], queryFn: listGoals })

/** Goal writes change the list, the detail, the Início card and maybe the notices. */
export async function invalidateGoals(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['goals'] }),
    queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  ])
}

export function ProgressBar({
  value,
  label,
}: {
  value: number
  label: string
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="bg-muted h-2 w-full overflow-hidden rounded-full"
    >
      <div
        className="bg-primary h-full rounded-full"
        style={{ width: `${value}%` }}
      />
    </div>
  )
}
