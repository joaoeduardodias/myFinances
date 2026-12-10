import type { FastifyBaseLogger } from 'fastify'

import { ConflictError } from '@/http/routes/_errors/conflict-error'
import { NotFoundError } from '@/http/routes/_errors/not-found-error'
import type { SimulationInput, SimulationView } from '@/http/routes/advisor/simulation-schema'
import { type AdvisorPack, isEmptyPack } from '@/lib/advisor/pack'
import { installmentCents, simulatePurchase } from '@/lib/advisor/purchase'
import { fromDbDate, toDbDate } from '@/lib/db-date'
import { descriptionKey } from '@/lib/finance/description-key'
import { commentPurchase } from '@/lib/gemini/advisor'
import { GeminiUnavailableError } from '@/lib/gemini/client'
import { prisma } from '@/lib/prisma'
import { isUniqueViolation } from '@/lib/prisma-errors'
import type { IsoDate } from '@/lib/today'

import { takeAdvisorCall } from './advisor-quota'
import { NOT_ENOUGH_DATA_TEXT } from './ask-advisor'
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

const ALREADY_BOUGHT = 'A compra já foi registrada.'

/** Each arming gets its own time, which goes into the notification key: re-arming notifies again. */
const ARM_ALERT = () => ({ alertActive: true, alertedAt: null, alertArmedAt: new Date() })

async function loadView(userId: string, id: string, today: IsoDate): Promise<SimulationView> {
  const [row, pack] = await Promise.all([findOwnedSimulation(userId, id), loadAdvisorPack(userId, today)])
  return toSimulationView(row, pack)
}

/** Claims the simulation only while it is not bought: a second "bought" finds nothing to update. */
function claim(client: Pick<typeof prisma, 'purchaseSimulation'>, userId: string, id: string, data: object) {
  return client.purchaseSimulation.updateMany({ where: { id, userId, decision: { not: 'BOUGHT' } }, data })
}

export async function decideSimulation(
  userId: string,
  id: string,
  decision: 'BOUGHT' | 'WAITING',
  today: IsoDate,
  accountId?: string,
): Promise<SimulationView> {
  const row = await findOwnedSimulation(userId, id)
  if (row.decision === 'BOUGHT') throw new ConflictError(ALREADY_BOUGHT)

  if (decision === 'WAITING') {
    const { count } = await claim(prisma, userId, id, { decision: 'WAITING', ...ARM_ALERT() })
    if (count === 0) throw new ConflictError(ALREADY_BOUGHT)
    return loadView(userId, id, today)
  }

  const isBooklet = row.paymentMethod === 'BOOKLET'
  if (isBooklet && accountId) {
    const account = await prisma.account.findFirst({ select: { id: true }, where: { id: accountId, userId } })
    if (!account) throw new NotFoundError('Conta não encontrada.')
  }

  await prisma.$transaction(async (tx) => {
    const { count } = await claim(tx, userId, id, { decision: 'BOUGHT', alertActive: false })
    if (count === 0) throw new ConflictError(ALREADY_BOUGHT)
    // Card installments already come in the bill from Pluggy: a recurrence would count them twice.
    if (!isBooklet || !row.firstDueDate) return
    const recurrence = await tx.recurrence
      .create({
        select: { id: true },
        data: {
          userId,
          accountId: accountId ?? null,
          kind: 'LOAN',
          direction: 'OUT',
          status: 'CONFIRMED',
          description: row.description,
          descriptionKey: descriptionKey(row.description),
          expectedAmountCents: installmentCents(row),
          dayRule: 'DAY_OF_MONTH',
          dayValue: row.firstDueDate.getUTCDate(),
          remainingInstallments: row.installments,
          remainingAsOf: toDbDate(today),
          // The first installment may be next month: none is due before it.
          startsOn: row.firstDueDate,
        },
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) throw new ConflictError('Já existe um recorrente com essa descrição nesse dia.')
        throw error
      })
    await tx.purchaseSimulation.update({ where: { id }, data: { recurrenceId: recurrence.id } })
  })
  return loadView(userId, id, today)
}

export async function setSimulationAlert(userId: string, id: string, active: boolean, today: IsoDate) {
  const row = await findOwnedSimulation(userId, id)
  if (active && row.decision === 'BOUGHT') throw new ConflictError(ALREADY_BOUGHT)
  await prisma.purchaseSimulation.update({
    where: { id },
    data: active ? ARM_ALERT() : { alertActive: false },
  })
  return loadView(userId, id, today)
}

/** The only simulation path that calls the AI; a stored comment is returned without spending quota. */
export async function commentSimulation(
  userId: string,
  id: string,
  today: IsoDate,
  deps: { log?: Pick<FastifyBaseLogger, 'info'> } = {},
): Promise<string | null> {
  const row = await findOwnedSimulation(userId, id)
  if (row.comment) return row.comment
  const pack = await loadAdvisorPack(userId, today)
  if (isEmptyPack(pack)) return NOT_ENOUGH_DATA_TEXT
  if (!(await takeAdvisorCall(today))) return null
  try {
    const { description, totalCents, installments, paymentMethod } = row
    const purchase = { description, totalCents, installments, paymentMethod }
    const comment = await commentPurchase(pack, purchase, simulatePurchase(pack, purchase))
    await prisma.purchaseSimulation.update({ where: { id }, data: { comment } })
    return comment
  } catch (error) {
    if (error instanceof GeminiUnavailableError) {
      deps.log?.info(`Gemini unavailable for the purchase comment: ${error.message}`)
      return null
    }
    throw error
  }
}
