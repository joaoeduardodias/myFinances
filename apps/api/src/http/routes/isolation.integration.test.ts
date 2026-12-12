import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { toDbDate } from '@/lib/db-date'
import { prisma } from '@/lib/prisma'
import { detectAndStoreRecurrences } from '@/services/detect-and-store-recurrences'
import { authHeaders, buildTestApp, signToken } from '@/test/helpers'

import { getAccounts } from './accounts/get-accounts'
import { commentSimulationRoute } from './advisor/comment-simulation'
import { decideSimulationRoute } from './advisor/decide-simulation'
import { getSimulations } from './advisor/get-simulations'
import { setSimulationAlertRoute } from './advisor/set-simulation-alert'
import { getCards } from './cards/get-cards'
import { updateCardCycle } from './cards/update-card-cycle'
import { deleteConnection } from './connections/delete-connection'
import { getConnections } from './connections/get-connections'
import { revokeConnectionRoute } from './connections/revoke-connection'
import { syncConnectionRoute } from './connections/sync-connection'
import { getDashboard } from './dashboard/get-dashboard'
import { createContributionRoute } from './goals/create-contribution'
import { deleteGoalRoute } from './goals/delete-goal'
import { getGoalRoute } from './goals/get-goal'
import { listGoalsRoute } from './goals/list-goals'
import { updateGoalRoute } from './goals/update-goal'
import { getDebts } from './holdings/get-debts'
import { getInvestments } from './holdings/get-investments'
import { getCategoryLimits } from './limits/get-category-limits'
import { getNotifications } from './notifications/get-notifications'
import { readNotifications } from './notifications/read-notifications'
import { deletePayslip } from './payslips/delete-payslip'
import { getPayslip } from './payslips/get-payslip'
import { getPayslipFile } from './payslips/get-payslip-file'
import { getPayslips } from './payslips/get-payslips'
import { reprocessPayslip } from './payslips/reprocess-payslip'
import { updatePayslipLines } from './payslips/update-payslip-lines'
import { unsubscribePush } from './push/unsubscribe-push'
import { createRecurrence } from './recurrences/create-recurrence'
import { deleteRecurrence } from './recurrences/delete-recurrence'
import { dismissLinkSuggestion } from './recurrences/dismiss-link-suggestion'
import { dismissRecurrence } from './recurrences/dismiss-recurrence'
import { getLinkCandidates } from './recurrences/get-link-candidates'
import { getRecurrence } from './recurrences/get-recurrence'
import { getRecurrences } from './recurrences/get-recurrences'
import { linkTransactions } from './recurrences/link-transactions'
import { unlinkTransaction } from './recurrences/unlink-transaction'
import { updateRecurrence } from './recurrences/update-recurrence'
import { exportTransactions } from './transactions/export-transactions'
import { getTransactionReview } from './transactions/get-transaction-review'
import { getTransactionSimilar } from './transactions/get-transaction-similar'
import { getTransactions } from './transactions/get-transactions'
import { saveTransactionRecurrence } from './transactions/save-transaction-recurrence'
import { updateTransactionCategory } from './transactions/update-transaction-category'
import { updateTransactionDescription } from './transactions/update-transaction-description'
import { updateTransactionTransfer } from './transactions/update-transaction-transfer'

// Só o que sai do processo é simulado; o banco e as rotas são de verdade.
vi.mock('@/lib/storage', () => ({
  MAX_PAYSLIP_BYTES: 5 * 1024 * 1024,
  payslipKey: (userId: string) => `payslips/${userId}/x.pdf`,
  putFile: vi.fn(),
  deleteFile: vi.fn(),
  getSignedFileUrl: vi.fn(async () => 'https://signed.example/file.pdf'),
  getFile: vi.fn(async () => Buffer.from('%PDF-1.4')),
}))

vi.mock('@/lib/pluggy/client', () => ({
  pluggy: {
    getItem: vi.fn(),
    listAccounts: vi.fn(),
    listTransactions: vi.fn(),
    listBills: vi.fn(),
    registerWebhook: vi.fn(),
    createConnectToken: vi.fn(),
    deleteItem: vi.fn(),
    listInvestments: vi.fn(async () => []),
    listLoans: vi.fn(async () => []),
  },
}))

const EMAIL_DOMAIN = '@isolation.integration.test'
const ANY_UUID = '00000000-0000-4000-8000-000000000000'
const pushEndpointA = `https://fcm.googleapis.com/fcm/send/isolation-${Date.now()}`

function isoMonthsAgo(months: number, day = 10) {
  const now = new Date()
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, day))
  return d.toISOString().slice(0, 10)
}

describe('isolamento entre usuários', () => {
  let app: FastifyInstance
  let tokenB: string
  let userAId: string
  let userBId: string
  let connectionId: string
  let bankId: string
  let cardId: string
  let transactionId: string
  let recurrenceId: string
  let payslipId: string
  let walletBId: string
  let simulationId: string
  let goalId: string

  async function cleanUp() {
    await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } })
  }

  beforeAll(async () => {
    await cleanUp()

    const [a, b] = await Promise.all(
      ['a', 'b'].map((name) =>
        prisma.user.create({
          data: { name: `Usuário ${name}`, email: `${name}${EMAIL_DOMAIN}`, passwordHash: 'x' },
        }),
      ),
    )
    userAId = a.id
    userBId = b.id

    const connection = await prisma.connection.create({
      data: {
        userId: userAId,
        pluggyItemId: `item-isolation-${Date.now()}`,
        connectorName: 'Banco A',
        status: 'UPDATED',
      },
    })
    connectionId = connection.id

    const bank = await prisma.account.create({
      data: {
        userId: userAId,
        connectionId,
        pluggyAccountId: `acc-bank-${Date.now()}`,
        type: 'BANK',
        name: 'Conta A',
        balanceCents: 500_000,
      },
    })
    bankId = bank.id

    await prisma.investment.create({
      data: { userId: userAId, connectionId, pluggyInvestmentId: `inv-isolation-${Date.now()}`, name: 'CDB A', type: 'FIXED_INCOME', balanceCents: 100_000 },
    })
    await prisma.loan.create({
      data: { userId: userAId, connectionId, pluggyLoanId: `loan-isolation-${Date.now()}`, productName: 'Empréstimo A', type: 'CREDITO_PESSOAL_SEM_CONSIGNACAO', outstandingBalanceCents: 200_000 },
    })

    const card = await prisma.account.create({
      data: {
        userId: userAId,
        connectionId,
        pluggyAccountId: `acc-card-${Date.now()}`,
        type: 'CREDIT',
        name: 'Cartão A',
        balanceCents: -90_000,
        closingDay: 20,
        dueDay: 28,
      },
    })
    cardId = card.id

    const tx = await prisma.transaction.create({
      data: {
        userId: userAId,
        accountId: bankId,
        date: toDbDate(isoMonthsAgo(0, 1)),
        description: 'Mercado A',
        descriptionKey: 'mercado a',
        amountCents: -12_000,
        status: 'POSTED',
        source: 'MANUAL',
      },
    })
    transactionId = tx.id

    const recurrence = await prisma.recurrence.create({
      data: {
        userId: userAId,
        accountId: bankId,
        description: 'Aluguel A',
        descriptionKey: 'aluguel a',
        direction: 'OUT',
        expectedAmountCents: 150_000,
        dayRule: 'DAY_OF_MONTH',
        dayValue: 5,
        status: 'SUGGESTED',
      },
    })
    recurrenceId = recurrence.id

    const payslip = await prisma.payslip.create({
      data: {
        userId: userAId,
        competence: '2026-09',
        type: 'MONTHLY',
        status: 'MANUAL',
        netCents: 400_000,
        fileKey: `payslips/${userAId}/a.pdf`,
        fileName: 'a.pdf',
        fileSha256: 'a'.repeat(64),
      },
    })
    payslipId = payslip.id

    const walletB = await prisma.account.create({
      data: { userId: userBId, type: 'WALLET', name: 'Carteira', balanceCents: 0 },
    })
    walletBId = walletB.id

    const simulation = await prisma.purchaseSimulation.create({
      data: { userId: userAId, description: 'TV', totalCents: 320_000, installments: 10, paymentMethod: 'BOOKLET', firstDueDate: toDbDate('2027-01-05') },
    })
    simulationId = simulation.id
    const goal = await prisma.savingsGoal.create({
      data: {
        userId: userAId,
        name: 'Meta de A',
        category: 'TRAVEL',
        targetCents: 100_000,
        mode: 'MANUAL',
        contributions: { create: { kind: 'DEPOSIT', amountCents: 10_000, date: new Date('2026-01-10') } },
      },
    })
    goalId = goal.id

    await prisma.categoryLimit.create({
      data: { userId: userAId, category: 'Mercado', status: 'ACTIVE', limitCents: 70_000, reviewedMonth: '2026-01' },
    })
    await prisma.notification.create({
      data: { userId: userAId, kind: 'CATEGORY_EXCEEDED', title: 'Limite de A', body: 'Aviso de A' },
    })
    await prisma.pushSubscription.create({
      data: { userId: userAId, endpoint: pushEndpointA, p256dh: 'p', auth: 'a' },
    })

    app = await buildTestApp(
      getConnections,
      getInvestments,
      getDebts,
      deleteConnection,
      revokeConnectionRoute,
      syncConnectionRoute,
      getAccounts,
      getTransactions,
      exportTransactions,
      getTransactionReview,
      updateTransactionCategory,
      updateTransactionDescription,
      getTransactionSimilar,
      saveTransactionRecurrence,
      updateTransactionTransfer,
      getRecurrences,
      updateRecurrence,
      dismissRecurrence,
      getRecurrence,
      createRecurrence,
      deleteRecurrence,
      getLinkCandidates,
      linkTransactions,
      unlinkTransaction,
      dismissLinkSuggestion,
      getCards,
      updateCardCycle,
      getPayslips,
      getPayslip,
      getPayslipFile,
      updatePayslipLines,
      reprocessPayslip,
      deletePayslip,
      getDashboard,
      getCategoryLimits,
      getNotifications,
      readNotifications,
      unsubscribePush,
      getSimulations,
      decideSimulationRoute,
      setSimulationAlertRoute,
      commentSimulationRoute,
      listGoalsRoute,
      getGoalRoute,
      updateGoalRoute,
      deleteGoalRoute,
      createContributionRoute,
    )
    tokenB = await signToken(app, { sub: userBId })
  })

  afterAll(async () => {
    await app?.close()
    await cleanUp()
    await prisma.$disconnect()
  })

  const asB = () => authHeaders(tokenB)

  describe('controle positivo: A enxerga o que é dele', () => {
    it.each([
      ['/connections', 'connections'],
      ['/transactions', 'transactions'],
      ['/recurrences', 'recurrences'],
      ['/cards', 'cards'],
      ['/payslips', 'payslips'],
      ['/advisor/simulations', 'simulations'],
      ['/investments', 'investments'],
      ['/debts', 'debts'],
      ['/goals', 'goals'],
    ])('GET %s', async (url, key) => {
      const tokenA = await signToken(app, { sub: userAId })
      const res = await app.inject({ method: 'GET', url, headers: authHeaders(tokenA) })
      expect(res.statusCode).toBe(200)
      expect(res.json()[key]).toHaveLength(1)
    })

    it('GET /accounts de A inclui as contas dele', async () => {
      const tokenA = await signToken(app, { sub: userAId })
      const res = await app.inject({ method: 'GET', url: '/accounts', headers: authHeaders(tokenA) })
      expect(res.statusCode).toBe(200)
      const ids = res.json().accounts.map((a: { id: string }) => a.id)
      expect(ids).toEqual(expect.arrayContaining([bankId, cardId]))
    })

    it('GET /dashboard de A tem o saldo da conta dele', async () => {
      const tokenA = await signToken(app, { sub: userAId })
      const res = await app.inject({ method: 'GET', url: '/dashboard', headers: authHeaders(tokenA) })
      expect(res.statusCode).toBe(200)
      expect(res.json().balanceCents).toBe(500_000)
    })

    it('GET /payslips/:id e /file respondem 200 para A', async () => {
      const headers = authHeaders(await signToken(app, { sub: userAId }))
      for (const url of [`/payslips/${payslipId}`, `/payslips/${payslipId}/file`]) {
        const res = await app.inject({ method: 'GET', url, headers })
        expect(res.statusCode).toBe(200)
      }
    })
  })

  describe('listas de B não trazem nada de A', () => {
    it.each([
      ['/connections', 'connections'],
      ['/transactions', 'transactions'],
      ['/recurrences', 'recurrences'],
      ['/cards', 'cards'],
      ['/payslips', 'payslips'],
      ['/investments', 'investments'],
      ['/debts', 'debts'],
      ['/goals', 'goals'],
    ])('GET %s', async (url, key) => {
      const res = await app.inject({ method: 'GET', url, headers: asB() })
      expect(res.statusCode).toBe(200)
      expect(res.json()[key]).toEqual([])
    })

    it('GET /transactions?accountId=<conta de A> as B returns nothing and zero totals', async () => {
      const res = await app.inject({ method: 'GET', url: `/transactions?accountId=${bankId}`, headers: asB() })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({
        transactions: [],
        totals: { incomeCents: 0, expenseCents: 0, netCents: 0 },
        days: [],
      })
    })

    it("GET /transactions/export as B never includes A's rows", async () => {
      const res = await app.inject({
        method: 'GET',
        url: `/transactions/export?from=2000-01-01&to=2100-01-01&accountId=${bankId}`,
        headers: asB(),
      })
      expect(res.statusCode).toBe(200)
      expect(res.body.trimEnd().split('\r\n')).toHaveLength(1)
    })

    it("GET /transactions/review as B never lists A's items", async () => {
      // Created here and removed after: a shared fixture would change the counts of the other list tests.
      const unpairedTransfer = await prisma.transaction.create({
        data: {
          userId: userAId,
          accountId: bankId,
          date: toDbDate(isoMonthsAgo(0, 1)),
          description: 'PIX A',
          descriptionKey: 'pix a',
          amountCents: -5_000,
          category: 'Outros',
          isTransfer: true,
          status: 'POSTED',
          source: 'MANUAL',
        },
      })
      try {
        const tokenA = await signToken(app, { sub: userAId })
        const asA = await app.inject({ method: 'GET', url: '/transactions/review', headers: authHeaders(tokenA) })
        expect(asA.json()).toMatchObject({
          recurrences: { total: 1 },
          transfers: { total: 1 },
          uncategorized: { total: 1 },
        })

        const res = await app.inject({ method: 'GET', url: '/transactions/review', headers: asB() })
        expect(res.statusCode).toBe(200)
        expect(res.json()).toEqual({
          recurrences: { total: 0, items: [] },
          transfers: { total: 0, items: [] },
          uncategorized: { total: 0, items: [] },
        })
      } finally {
        await prisma.transaction.delete({ where: { id: unpairedTransfer.id } })
      }
    })

    it('GET /accounts traz só a Carteira de B', async () => {
      const res = await app.inject({ method: 'GET', url: '/accounts', headers: asB() })
      expect(res.statusCode).toBe(200)
      const { accounts } = res.json()
      expect(accounts).toHaveLength(1)
      expect(accounts[0]).toMatchObject({ id: walletBId, type: 'WALLET' })
    })

    it('GET /dashboard de B tem saldo zero', async () => {
      const res = await app.inject({ method: 'GET', url: '/dashboard', headers: asB() })
      expect(res.statusCode).toBe(200)
      expect(res.json().balanceCents).toBe(0)
    })
  })

  describe('limites e avisos', () => {
    it('B não vê o limite de A', async () => {
      const res = await app.inject({ method: 'GET', url: '/category-limits', headers: asB() })
      expect(res.statusCode).toBe(200)
      const mercado = res.json().limits.find((l: { category: string }) => l.category === 'Mercado')
      expect(mercado).toMatchObject({ status: 'NEW', limitCents: null })
    })

    it('controle positivo: A vê o limite dele', async () => {
      const headers = authHeaders(await signToken(app, { sub: userAId }))
      const res = await app.inject({ method: 'GET', url: '/category-limits', headers })
      const mercado = res.json().limits.find((l: { category: string }) => l.category === 'Mercado')
      expect(mercado).toMatchObject({ status: 'ACTIVE', limitCents: 70_000 })
    })

    it('B não vê o aviso de A', async () => {
      const res = await app.inject({ method: 'GET', url: '/notifications', headers: asB() })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({ unreadCount: 0, notifications: [] })
    })

    it('POST /notifications/read de B deixa os avisos de A não lidos', async () => {
      const read = await app.inject({ method: 'POST', url: '/notifications/read', headers: asB() })
      expect(read.statusCode).toBe(204)
      const headers = authHeaders(await signToken(app, { sub: userAId }))
      const res = await app.inject({ method: 'GET', url: '/notifications', headers })
      expect(res.json().unreadCount).toBe(1)
      expect(res.json().notifications[0]).toMatchObject({ title: 'Limite de A', read: false })
    })

    it('DELETE /push/subscriptions de B não apaga a inscrição de A', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: '/push/subscriptions',
        headers: asB(),
        payload: { endpoint: pushEndpointA },
      })
      expect(res.statusCode).toBe(204)
      expect(await prisma.pushSubscription.count({ where: { endpoint: pushEndpointA } })).toBe(1)
    })
  })

  describe('acesso por id de A com o token de B é 404', () => {
    const ids = () => ({
      connectionId,
      cardId,
      transactionId,
      recurrenceId,
      payslipId,
      simulationId,
      goalId,
    })

    const cases: Array<[string, string, (i: ReturnType<typeof ids>) => string, unknown?]> = [
      ['DELETE', 'connections/:id', (i) => `/connections/${i.connectionId}`],
      ['GET', 'goals/:id', (i) => `/goals/${i.goalId}`],
      ['PATCH', 'goals/:id', (i) => `/goals/${i.goalId}`, { name: 'Meta de B' }],
      ['DELETE', 'goals/:id', (i) => `/goals/${i.goalId}`],
      [
        'POST',
        'goals/:id/contributions',
        (i) => `/goals/${i.goalId}/contributions`,
        { kind: 'WITHDRAWAL', amountCents: 10_000, date: '2026-01-10' },
      ],
      ['PATCH', 'advisor/simulations/:id/decision', (i) => `/advisor/simulations/${i.simulationId}/decision`, { decision: 'BOUGHT' }],
      ['POST', 'advisor/simulations/:id/comment', (i) => `/advisor/simulations/${i.simulationId}/comment`],
      ['PATCH', 'advisor/simulations/:id/alert', (i) => `/advisor/simulations/${i.simulationId}/alert`, { active: true }],
      ['POST', 'connections/:id/sync', (i) => `/connections/${i.connectionId}/sync`],
      ['POST', 'connections/:id/revoke', (i) => `/connections/${i.connectionId}/revoke`],
      [
        'PATCH',
        'transactions/:id/category',
        (i) => `/transactions/${i.transactionId}/category`,
        { category: 'Mercado' },
      ],
      [
        'PATCH',
        'transactions/:id/description',
        (i) => `/transactions/${i.transactionId}/description`,
        { description: 'Outro texto' },
      ],
      [
        'PATCH',
        'transactions/:id/description (parecidas)',
        (i) => `/transactions/${i.transactionId}/description`,
        { description: 'Outro texto', applyToSimilar: true },
      ],
      ['GET', 'transactions/:id/similar', (i) => `/transactions/${i.transactionId}/similar`],
      ['POST', 'transactions/:id/recurrence', (i) => `/transactions/${i.transactionId}/recurrence`],
      [
        'PATCH',
        'transactions/:id/transfer',
        (i) => `/transactions/${i.transactionId}/transfer`,
        { isTransfer: true },
      ],
      [
        'PATCH',
        'recurrences/:id',
        (i) => `/recurrences/${i.recurrenceId}`,
        { status: 'CONFIRMED' },
      ],
      ['POST', 'recurrences/:id/dismiss', (i) => `/recurrences/${i.recurrenceId}/dismiss`],
      ['GET', 'recurrences/:id', (i) => `/recurrences/${i.recurrenceId}`],
      ['DELETE', 'recurrences/:id', (i) => `/recurrences/${i.recurrenceId}`],
      ['GET', 'recurrences/:id/link-candidates', (i) => `/recurrences/${i.recurrenceId}/link-candidates`],
      [
        'POST',
        'recurrences/:id/links',
        (i) => `/recurrences/${i.recurrenceId}/links`,
        // A lista de casos é montada antes do `beforeAll`: o recorrente de A é que barra.
        { transactionIds: [ANY_UUID] },
      ],
      ['DELETE', 'recurrences/:id/links/:transactionId', (i) => `/recurrences/${i.recurrenceId}/links/${i.transactionId}`],
      [
        'POST',
        'recurrences/:id/link-dismissals',
        (i) => `/recurrences/${i.recurrenceId}/link-dismissals`,
        { transactionId: ANY_UUID },
      ],
      ['PATCH', 'cards/:id', (i) => `/cards/${i.cardId}`, { closingDay: 1, dueDay: 8 }],
      ['GET', 'payslips/:id', (i) => `/payslips/${i.payslipId}`],
      ['GET', 'payslips/:id/file', (i) => `/payslips/${i.payslipId}/file`],
      [
        'PUT',
        'payslips/:id/lines',
        (i) => `/payslips/${i.payslipId}/lines`,
        {
          netCents: 1,
          lines: [{ kind: 'EARNING', description: 'x', reference: null, amountCents: 1 }],
        },
      ],
      ['POST', 'payslips/:id/reprocess', (i) => `/payslips/${i.payslipId}/reprocess`],
      ['DELETE', 'payslips/:id', (i) => `/payslips/${i.payslipId}`],
    ]

    it.each(cases)('%s %s', async (method, _label, url, payload) => {
      const res = await app.inject({
        method: method as 'GET',
        url: url(ids()),
        headers: asB(),
        payload: payload as object | undefined,
      })
      expect(res.statusCode).toBe(404)
    })

    it('B não vincula a transação de A ao próprio recorrente', async () => {
      const created = await app.inject({
        method: 'POST',
        url: '/recurrences',
        headers: asB(),
        payload: {
          description: 'Conta de B',
          direction: 'OUT',
          expectedAmountCents: 1000,
          dayRule: 'DAY_OF_MONTH',
          dayValue: 3,
        },
      })
      expect(created.statusCode).toBe(201)
      const recurrenceB = created.json().recurrence.id

      const linked = await app.inject({
        method: 'POST',
        url: `/recurrences/${recurrenceB}/links`,
        headers: asB(),
        payload: { transactionIds: [transactionId] },
      })
      expect(linked.statusCode).toBe(404)

      const candidates = await app.inject({
        method: 'GET',
        url: `/recurrences/${recurrenceB}/link-candidates`,
        headers: asB(),
      })
      expect(candidates.json().items.map((t: { id: string }) => t.id)).not.toContain(transactionId)
    })

    it('POST /connections/:id/sync não chega ao Pluggy', async () => {
      const { pluggy } = await import('@/lib/pluggy/client')
      for (const fn of Object.values(pluggy)) expect(fn).not.toHaveBeenCalled()
    })

    it('nada de A foi alterado pelas tentativas de B', async () => {
      const [connection, card, tx, recurrence, payslip] = await Promise.all([
        prisma.connection.findUnique({ where: { id: connectionId } }),
        prisma.account.findUniqueOrThrow({ where: { id: cardId } }),
        prisma.transaction.findUniqueOrThrow({ where: { id: transactionId } }),
        prisma.recurrence.findUniqueOrThrow({ where: { id: recurrenceId } }),
        prisma.payslip.findUnique({ where: { id: payslipId } }),
      ])
      expect(connection).not.toBeNull()
      expect(connection?.status).not.toBe('REVOKED')
      expect(card).toMatchObject({ closingDay: 20, dueDay: 28 })
      expect(tx).toMatchObject({ category: null, isTransfer: false, recurrenceId: null })
      expect(recurrence.status).toBe('SUGGESTED')
      expect(await prisma.recurrenceLinkDismissal.count({ where: { recurrenceId } })).toBe(0)
      expect(payslip).not.toBeNull()
      const goal = await prisma.savingsGoal.findUniqueOrThrow({ where: { id: goalId }, include: { contributions: true } })
      expect(goal.name).toBe('Meta de A')
      expect(goal.contributions).toHaveLength(1)
    })
  })

  it('recorrência descartada de A não volta como sugestão na detecção', async () => {
    const tokenA = await signToken(app, { sub: userAId })
    const dismissed = await app.inject({
      method: 'POST',
      url: `/recurrences/${recurrenceId}/dismiss`,
      headers: authHeaders(tokenA),
    })
    expect(dismissed.statusCode).toBe(204)

    // Histórico que qualifica como recorrência: mesmo lançamento, 3 meses, valor e dia estáveis.
    // Controle positivo: a mesma história sob outra descrição, sem linha de
    // Recurrence, tem de ser sugerida. Sem isso, `created === 0` valeria também
    // se o histórico semeado não qualificasse.
    await prisma.transaction.createMany({
      data: [
        ['Aluguel A', 'aluguel a', -150_000],
        ['Internet A', 'internet a', -10_000],
      ].flatMap(([description, descriptionKey, amountCents]) =>
        [1, 2, 3].map((months) => ({
          userId: userAId,
          accountId: bankId,
          date: toDbDate(isoMonthsAgo(months)),
          description: description as string,
          descriptionKey: descriptionKey as string,
          amountCents: amountCents as number,
          status: 'POSTED' as const,
          source: 'MANUAL' as const,
        })),
      ),
    })

    const created = await detectAndStoreRecurrences(userAId)

    expect(created).toBe(1)
    const rows = await prisma.recurrence.findMany({ where: { userId: userAId } })
    expect(rows).toHaveLength(2)
    expect(rows.filter((r) => r.descriptionKey === 'aluguel a')).toEqual([
      expect.objectContaining({ id: recurrenceId, status: 'DISMISSED' }),
    ])
    expect(rows.find((r) => r.descriptionKey === 'internet a')).toMatchObject({
      status: 'SUGGESTED',
    })
  })
})
