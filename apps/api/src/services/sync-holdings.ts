import { toDbDate } from '@/lib/db-date'
import type { PluggyClient } from '@/lib/pluggy/client'
import { type InvestmentFields, isRevolvingCredit, type LoanFields, parsePluggyInvestment, parsePluggyLoan } from '@/lib/pluggy/holdings'
import { prisma } from '@/lib/prisma'

type HoldingsConnection = { id: string; userId: string; pluggyItemId: string }

const dbDate = (date: string | null) => (date ? toDbDate(date) : null)

/** Id da Pluggy de um item cru, mesmo inválido: ele não some do banco por não ter passado na validação. */
function rawId(raw: unknown): string | null {
  return typeof raw === 'object' && raw !== null && typeof (raw as { id?: unknown }).id === 'string'
    ? (raw as { id: string }).id
    : null
}

/** Valida cada item; o inválido fica de fora com um aviso (só o id, sem valores). */
function parseEach<T>(raws: unknown[], parse: (raw: unknown) => T | null, kind: string): T[] {
  const parsed: T[] = []
  for (const raw of raws) {
    const item = parse(raw)
    if (item) parsed.push(item)
    else console.warn(`Ignoring invalid Pluggy ${kind}`, { id: rawId(raw) })
  }
  return parsed
}

function investmentData(inv: InvestmentFields) {
  const { pluggyInvestmentId: _id, active: _active, dueDate, ...fields } = inv
  return { ...fields, dueDate: dbDate(dueDate) }
}

function loanData(loan: LoanFields) {
  const { pluggyLoanId: _id, contractDate, endsOn, ...fields } = loan
  return { ...fields, contractDate: dbDate(contractDate), endsOn: dbDate(endsOn) }
}

async function syncInvestments(client: PluggyClient, connection: HoldingsConnection) {
  const raws = await client.listInvestments(connection.pluggyItemId)
  // Lista vazia pode ser falha da Pluggy: nada é apagado (mesma regra das transações).
  if (raws.length === 0) return
  const parsed = parseEach(raws, parsePluggyInvestment, 'investment')
  const keep = parsed.filter((inv) => inv.active)
  const ids = raws.map(rawId).filter((id): id is string => id !== null)
  const parsedIds = new Set(parsed.map((inv) => inv.pluggyInvestmentId))
  const foreign = await prisma.investment.findMany({
    where: { pluggyInvestmentId: { in: ids }, userId: { not: connection.userId } },
    select: { pluggyInvestmentId: true },
  })
  const foreignIds = new Set(foreign.map((f) => f.pluggyInvestmentId))

  for (const inv of keep) {
    // Um item da Pluggy pertence a um único usuário; nunca escrevemos no de outro.
    if (foreignIds.has(inv.pluggyInvestmentId)) continue
    const data = { ...investmentData(inv), connectionId: connection.id }
    await prisma.investment.upsert({
      where: { pluggyInvestmentId: inv.pluggyInvestmentId },
      create: { ...data, userId: connection.userId, pluggyInvestmentId: inv.pluggyInvestmentId },
      update: data,
    })
  }
  // Some o que saiu da Pluggy e o resgatado; o inválido fica como estava.
  const invalidIds = ids.filter((id) => !parsedIds.has(id))
  await prisma.investment.deleteMany({
    where: {
      connectionId: connection.id,
      pluggyInvestmentId: { notIn: [...keep.map((inv) => inv.pluggyInvestmentId), ...invalidIds] },
    },
  })
}

async function syncLoans(client: PluggyClient, connection: HoldingsConnection) {
  const raws = await client.listLoans(connection.pluggyItemId)
  if (raws.length === 0) return
  // Cheque especial: o "saldo devedor" é o limite contratado, não o usado.
  const parsed = parseEach(raws, parsePluggyLoan, 'loan')
  const keep = parsed.filter((loan) => !isRevolvingCredit(loan.type))
  const ids = raws.map(rawId).filter((id): id is string => id !== null)
  const parsedIds = new Set(parsed.map((loan) => loan.pluggyLoanId))
  const foreign = await prisma.loan.findMany({
    where: { pluggyLoanId: { in: ids }, userId: { not: connection.userId } },
    select: { pluggyLoanId: true },
  })
  const foreignIds = new Set(foreign.map((f) => f.pluggyLoanId))

  for (const loan of keep) {
    if (foreignIds.has(loan.pluggyLoanId)) continue
    const data = { ...loanData(loan), connectionId: connection.id }
    await prisma.loan.upsert({
      where: { pluggyLoanId: loan.pluggyLoanId },
      create: { ...data, userId: connection.userId, pluggyLoanId: loan.pluggyLoanId },
      update: data,
    })
  }
  const invalidIds = ids.filter((id) => !parsedIds.has(id))
  await prisma.loan.deleteMany({
    where: { connectionId: connection.id, pluggyLoanId: { notIn: [...keep.map((l) => l.pluggyLoanId), ...invalidIds] } },
  })
}

/**
 * Investimentos e empréstimos do item. Cada produto falha sozinho: o que já
 * estava guardado fica, e a sincronização das contas e transações segue.
 */
export async function syncHoldings(client: PluggyClient, connection: HoldingsConnection): Promise<void> {
  for (const [kind, sync] of [
    ['investments', syncInvestments],
    ['loans', syncLoans],
  ] as const) {
    try {
      await sync(client, connection)
    } catch (error) {
      console.error(`Failed to sync Pluggy ${kind}`, { connectionId: connection.id, error })
    }
  }
}
