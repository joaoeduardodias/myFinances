import { NotFoundError } from '@/http/routes/_errors/not-found-error'
import type { SimulationInput, SimulationView } from '@/http/routes/advisor/simulation-schema'
import type { AdvisorPack } from '@/lib/advisor/pack'
import { simulatePurchase } from '@/lib/advisor/purchase'
import { fromDbDate, toDbDate } from '@/lib/db-date'
import { prisma } from '@/lib/prisma'
import type { IsoDate } from '@/lib/today'

import { loadAdvisorPack } from './load-advisor-pack'

const LIST_LIMIT = 20

export const simulationSelect = {
  id: true,
  description: true,
  totalCents: true,
  installments: true,
  paymentMethod: true,
  firstDueDate: true,
  decision: true,
  alertActive: true,
  alertedAt: true,
  recurrenceId: true,
  comment: true,
  createdAt: true,
} as const

type SimulationRow = {
  id: string
  description: string
  totalCents: number
  installments: number
  paymentMethod: SimulationView['paymentMethod']
  firstDueDate: Date | null
  decision: SimulationView['decision']
  alertActive: boolean
  alertedAt: Date | null
  recurrenceId: string | null
  comment: string | null
  createdAt: Date
}

export function toSimulationView(row: SimulationRow, pack: AdvisorPack): SimulationView {
  return {
    ...row,
    firstDueDate: row.firstDueDate ? fromDbDate(row.firstDueDate) : null,
    alertedAt: row.alertedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    result: simulatePurchase(pack, row),
  }
}

/** Never calls the AI: the numbers come from the rules over the advisor pack. */
export async function createSimulation(userId: string, input: SimulationInput, today: IsoDate): Promise<SimulationView> {
  const [row, pack] = await Promise.all([
    prisma.purchaseSimulation.create({
      select: simulationSelect,
      data: {
        userId,
        description: input.description,
        totalCents: input.totalCents,
        installments: input.installments,
        paymentMethod: input.paymentMethod,
        firstDueDate: input.firstDueDate ? toDbDate(input.firstDueDate) : null,
      },
    }),
    loadAdvisorPack(userId, today),
  ])
  return toSimulationView(row, pack)
}

export async function listSimulations(userId: string, today: IsoDate): Promise<SimulationView[]> {
  const rows = await prisma.purchaseSimulation.findMany({
    select: simulationSelect,
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: LIST_LIMIT,
  })
  if (rows.length === 0) return []
  const pack = await loadAdvisorPack(userId, today)
  return rows.map((row) => toSimulationView(row, pack))
}

export async function findOwnedSimulation(userId: string, id: string) {
  const row = await prisma.purchaseSimulation.findFirst({ select: simulationSelect, where: { id, userId } })
  if (!row) throw new NotFoundError('Simulação não encontrada.')
  return row
}
