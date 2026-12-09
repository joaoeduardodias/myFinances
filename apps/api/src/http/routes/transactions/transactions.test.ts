import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  authHeaders,
  buildTestApp,
  makePrismaMock,
  resetPrismaMocks,
  signToken,
  uuid,
} from '@/test/helpers'

const prismaMock = makePrismaMock()
const checkAlerts = vi.fn()

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/services/on-new-transactions', () => ({
  onNewTransactions: async (...args: unknown[]) => {
    try {
      await checkAlerts(...args)
    } catch {}
  },
}))

const { getTransactions } = await import('./get-transactions')
const { updateTransactionCategory } = await import('./update-transaction-category')
const { updateTransactionDescription } = await import('./update-transaction-description')
const { getTransactionSimilar } = await import('./get-transaction-similar')
const { saveTransactionRecurrence } = await import('./save-transaction-recurrence')
const { updateTransactionNecessity } = await import('./update-transaction-necessity')
const { updateTransactionTransfer } = await import('./update-transaction-transfer')
const { createManualTransaction } = await import('./create-manual-transaction')
const { deleteManualTransaction } = await import('./delete-manual-transaction')
const { getCategories } = await import('../categories/get-categories')

const userA = uuid('user-a')
const userB = uuid('user-b')
const txId = uuid('tx')
const pairId = uuid('pair')
const walletId = uuid('wallet')

async function call(
  plugin: Parameters<typeof buildTestApp>[0],
  opts: { method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; url: string; body?: unknown; user?: string },
) {
  const app = await buildTestApp(plugin)
  const token = await signToken(app, { sub: opts.user ?? userA })
  return app.inject({
    method: opts.method,
    url: opts.url,
    headers: authHeaders(token),
    ...(opts.body ? { payload: opts.body as object } : {}),
  })
}

beforeEach(() => {
  resetPrismaMocks(prismaMock)
  prismaMock.$transaction.mockImplementation((cb: (p: unknown) => unknown) => cb(prismaMock))
})

describe('GET /transactions', () => {
  beforeEach(() => {
    prismaMock.transaction.aggregate.mockResolvedValue({ _sum: { amountCents: null } })
    prismaMock.transaction.groupBy.mockResolvedValue([])
  })

  const row = {
    id: txId,
    accountId: uuid('acc'),
    date: new Date('2026-10-05T00:00:00Z'),
    description: 'IFOOD',
    amountCents: -4500,
    category: null,
    categoryLocked: false,
    isTransfer: false,
    source: 'PLUGGY',
    account: { name: 'Nubank', type: 'BANK' },
    necessity: null,
    recurrenceId: null,
    installmentNumber: null,
    totalInstallments: null,
    descriptionLocked: false,
  }

  it('sem tipo deixa as transferências de fora; kind=transfer traz só elas', async () => {
    prismaMock.transaction.count.mockResolvedValue(0)
    prismaMock.transaction.findMany.mockResolvedValue([])

    await call(getTransactions, { method: 'GET', url: '/transactions' })
    await call(getTransactions, { method: 'GET', url: '/transactions?kind=transfer' })

    expect(prismaMock.transaction.findMany.mock.calls[0][0].where.AND).toContainEqual({ isTransfer: false })
    expect(prismaMock.transaction.findMany.mock.calls[1][0].where.AND).toContainEqual({ isTransfer: true })
  })

  it('devolve a conta do outro lado da transferência', async () => {
    prismaMock.transaction.count.mockResolvedValue(1)
    prismaMock.transaction.findMany.mockResolvedValue([
      { ...row, isTransfer: true, transferPair: { account: { name: 'Caixa' } } },
    ])

    const res = await call(getTransactions, { method: 'GET', url: '/transactions' })

    expect(res.json().transactions[0]).toMatchObject({ transferAccount: 'Caixa' })
    expect(res.json().transactions[0]).not.toHaveProperty('transferPair')
  })

  it('kind=expense exclui transferências e pagina em 50', async () => {
    prismaMock.transaction.count.mockResolvedValue(120)
    prismaMock.transaction.findMany.mockResolvedValue([row])

    const res = await call(getTransactions, {
      method: 'GET',
      url: '/transactions?kind=expense&page=2&from=2026-10-01&to=2026-10-31',
    })

    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.page).toBe(2)
    expect(body.totalPages).toBe(3)
    expect(body.transactions[0].date).toBe('2026-10-05')
    expect(body.transactions[0].account).toEqual({ name: 'Nubank', type: 'BANK' })
    const args = prismaMock.transaction.findMany.mock.calls[0][0]
    expect(args.where.AND).toEqual(
      expect.arrayContaining([{ userId: userA }, { amountCents: { lt: 0 }, isTransfer: false }]),
    )
    expect(args.skip).toBe(50)
    expect(args.take).toBe(50)
    expect(args.orderBy).toEqual([{ date: 'desc' }, { date: 'desc' }, { id: 'asc' }])
  })

  it('ordena pela coluna pedida, com a categoria vazia por último', async () => {
    prismaMock.transaction.count.mockResolvedValue(0)
    prismaMock.transaction.findMany.mockResolvedValue([])
    await call(getTransactions, { method: 'GET', url: '/transactions?sort=category&order=asc' })
    expect(prismaMock.transaction.findMany.mock.calls[0][0].orderBy[0]).toEqual({
      category: { sort: 'asc', nulls: 'last' },
    })
    await call(getTransactions, { method: 'GET', url: '/transactions?sort=account&order=desc' })
    expect(prismaMock.transaction.findMany.mock.calls[1][0].orderBy[0]).toEqual({ account: { name: 'desc' } })
  })

  it('accepts repeated accountId', async () => {
    prismaMock.transaction.count.mockResolvedValue(0)
    prismaMock.transaction.findMany.mockResolvedValue([])
    const a = uuid('acc-1')
    const b = uuid('acc-2')
    const res = await call(getTransactions, {
      method: 'GET',
      url: `/transactions?accountId=${a}&accountId=${b}`,
    })
    expect(res.statusCode).toBe(200)
    expect(prismaMock.transaction.findMany.mock.calls[0][0].where.AND).toContainEqual({
      accountId: { in: [a, b] },
    })
  })

  it('a huge numeric q still searches the text and adds no amount condition', async () => {
    prismaMock.transaction.count.mockResolvedValue(0)
    prismaMock.transaction.findMany.mockResolvedValue([])
    const res = await call(getTransactions, { method: 'GET', url: '/transactions?q=99999999999' })
    expect(res.statusCode).toBe(200)
    const serialized = JSON.stringify(prismaMock.transaction.findMany.mock.calls[0][0].where)
    expect(serialized).toContain('"description":{"contains":"99999999999"')
    expect(serialized).not.toContain('amountCents')
  })

  it('rejects more than 50 accountIds with 400', async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `accountId=${uuid(`acc-${i}`)}`).join('&')
    const res = await call(getTransactions, { method: 'GET', url: `/transactions?${ids}` })
    expect(res.statusCode).toBe(400)
  })

  it('rejects an unknown accountType with 400', async () => {
    const res = await call(getTransactions, { method: 'GET', url: '/transactions?accountType=CHECKING' })
    expect(res.statusCode).toBe(400)
  })

  it('rejects from after to with 400 and the pt-BR message', async () => {
    const res = await call(getTransactions, {
      method: 'GET',
      url: '/transactions?from=2026-10-31&to=2026-10-01',
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().message).toContain('A data inicial deve ser antes da final.')
  })

  it('returns the total count of the filter, not only of the page', async () => {
    prismaMock.transaction.count.mockResolvedValue(120)
    prismaMock.transaction.findMany.mockResolvedValue([row])
    prismaMock.transaction.aggregate.mockResolvedValue({ _sum: { amountCents: 0 } })
    prismaMock.transaction.groupBy.mockResolvedValue([])

    const res = await call(getTransactions, { method: 'GET', url: '/transactions' })

    expect(res.json()).toMatchObject({ total: 120, totalPages: 3 })
  })

  it('returns the new transaction fields, the totals and the net per day', async () => {
    const other = { ...row, id: uuid('tx2'), date: new Date('2026-10-04T00:00:00Z') }
    prismaMock.transaction.count.mockResolvedValue(2)
    prismaMock.transaction.findMany.mockResolvedValue([
      { ...row, necessity: 'ESSENTIAL', installmentNumber: 2, totalInstallments: 5, descriptionLocked: true },
      other,
    ])
    prismaMock.transaction.aggregate
      .mockResolvedValueOnce({ _sum: { amountCents: 10_000 } })
      .mockResolvedValueOnce({ _sum: { amountCents: -4_500 } })
    prismaMock.transaction.groupBy.mockResolvedValue([
      { date: new Date('2026-10-04T00:00:00Z'), _sum: { amountCents: -100 } },
    ])

    const res = await call(getTransactions, { method: 'GET', url: '/transactions' })

    const body = res.json()
    expect(body.transactions[0]).toMatchObject({
      necessity: 'ESSENTIAL',
      recurrenceId: null,
      installmentNumber: 2,
      totalInstallments: 5,
      descriptionLocked: true,
    })
    expect(body.totals).toEqual({ incomeCents: 10_000, expenseCents: -4_500, netCents: 5_500 })
    // Page order (2026-10-05 first); a date with only transfers would come back as 0.
    expect(body.days).toEqual([
      { date: '2026-10-05', netCents: 0 },
      { date: '2026-10-04', netCents: -100 },
    ])
    expect(prismaMock.transaction.groupBy.mock.calls[0][0].where.AND).toContainEqual({
      isTransfer: false,
      date: { in: [row.date, other.date] },
    })
  })

  it('coluna de ordenação desconhecida dá 400', async () => {
    const res = await call(getTransactions, { method: 'GET', url: '/transactions?sort=id' })
    expect(res.statusCode).toBe(400)
  })

  it('category=none traz as nulas e totalPages mínimo é 1', async () => {
    prismaMock.transaction.count.mockResolvedValue(0)
    prismaMock.transaction.findMany.mockResolvedValue([])
    const res = await call(getTransactions, { method: 'GET', url: '/transactions?category=none' })
    expect(res.json().totalPages).toBe(1)
    expect(prismaMock.transaction.findMany.mock.calls[0][0].where.AND).toContainEqual({ category: null })
  })
})

describe('PATCH /transactions/:id/category', () => {
  const catTx = { id: txId, accountId: uuid('acc'), amountCents: -4290, descriptionKey: 'ifood' }
  const patchCategory = (body: object) =>
    call(updateTransactionCategory, { method: 'PATCH', url: `/transactions/${txId}/category`, body })

  it('sem confirmar, trava só esta', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(catTx)

    const res = await patchCategory({ category: 'Restaurante' })

    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.updateMany).toHaveBeenCalledWith({
      where: { id: txId },
      data: { category: 'Restaurante', categoryLocked: true },
    })
  })

  it('confirmado, trava esta e as iguais (texto, valor e conta)', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(catTx)

    await patchCategory({ category: 'Restaurante', applyToSimilar: true })

    expect(prismaMock.transaction.updateMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { id: txId },
          { userId: userA, descriptionKey: 'ifood', amountCents: -4290, accountId: catTx.accountId, id: { not: txId } },
        ],
      },
      data: { category: 'Restaurante', categoryLocked: true },
    })
  })

  it('chave vazia trava só a transação, mesmo confirmado', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ ...catTx, descriptionKey: '' })
    const res = await patchCategory({ category: 'Outros', applyToSimilar: true })
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.updateMany.mock.calls[0][0].where).toEqual({ id: txId })
  })

  it('categoria fora da lista dá 400', async () => {
    const res = await call(updateTransactionCategory, {
      method: 'PATCH',
      url: `/transactions/${txId}/category`,
      body: { category: 'Inexistente' },
    })
    expect(res.statusCode).toBe(400)
  })

  it('transação de outro usuário dá 404', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    const res = await call(updateTransactionCategory, {
      method: 'PATCH',
      url: `/transactions/${txId}/category`,
      body: { category: 'Outros' },
      user: userB,
    })
    expect(res.statusCode).toBe(404)
    expect(prismaMock.transaction.findFirst.mock.calls[0][0].where).toMatchObject({
      id: txId,
      userId: userB,
    })
  })
})

describe('PATCH /transactions/:id/necessity', () => {
  const url = `/transactions/${txId}/necessity`

  it('grava a marca num débito do usuário', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ id: txId, amountCents: -4500, isTransfer: false })
    const res = await call(updateTransactionNecessity, {
      method: 'PATCH',
      url,
      body: { necessity: 'AVOIDABLE' },
    })
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: txId, userId: userA } }),
    )
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId },
      data: { necessity: 'AVOIDABLE' },
    })
  })

  it('PATCH necessity aceita EMERGENCY', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ id: txId, amountCents: -4500, isTransfer: false })
    const res = await call(updateTransactionNecessity, {
      method: 'PATCH',
      url,
      body: { necessity: 'EMERGENCY' },
    })
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId },
      data: { necessity: 'EMERGENCY' },
    })
  })

  it('null tira a marca', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ id: txId, amountCents: -4500, isTransfer: false })
    const res = await call(updateTransactionNecessity, { method: 'PATCH', url, body: { necessity: null } })
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId },
      data: { necessity: null },
    })
  })

  it('transação de outro usuário dá 404', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    const res = await call(updateTransactionNecessity, {
      method: 'PATCH',
      url,
      body: { necessity: 'ESSENTIAL' },
      user: userB,
    })
    expect(res.statusCode).toBe(404)
    expect(prismaMock.transaction.update).not.toHaveBeenCalled()
  })

  it('crédito ou transferência dá 400', async () => {
    prismaMock.transaction.findFirst.mockResolvedValueOnce({ id: txId, amountCents: 5000, isTransfer: false })
    const credit = await call(updateTransactionNecessity, {
      method: 'PATCH',
      url,
      body: { necessity: 'ESSENTIAL' },
    })
    expect(credit.statusCode).toBe(400)

    prismaMock.transaction.findFirst.mockResolvedValueOnce({ id: txId, amountCents: -5000, isTransfer: true })
    const transfer = await call(updateTransactionNecessity, {
      method: 'PATCH',
      url,
      body: { necessity: 'ESSENTIAL' },
    })
    expect(transfer.statusCode).toBe(400)
    expect(prismaMock.transaction.update).not.toHaveBeenCalled()
  })
})

describe('PATCH /transactions/:id/description', () => {
  const url = `/transactions/${txId}/description`
  const patch = (description: string, user?: string) =>
    call(updateTransactionDescription, { method: 'PATCH', url, body: { description }, user })

  it('PATCH description de transação da Pluggy trava e guarda o texto do banco', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: txId,
      source: 'PLUGGY',
      description: 'PIX JOAO',
      originalDescription: null,
    })
    const res = await patch('Almoço com Ana')
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: txId, userId: userA } }),
    )
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId },
      data: { description: 'Almoço com Ana', descriptionLocked: true, originalDescription: 'PIX JOAO' },
    })
    expect(prismaMock.transaction.update.mock.calls[0][0].data).not.toHaveProperty('descriptionKey')
  })

  it('segunda edição mantém o texto do banco', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: txId,
      source: 'PLUGGY',
      description: 'Almoço com Ana',
      originalDescription: 'PIX JOAO',
    })
    const res = await patch('Almoço')
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId },
      data: { description: 'Almoço', descriptionLocked: true, originalDescription: 'PIX JOAO' },
    })
  })

  it('lançamento manual só troca a descrição', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: txId,
      source: 'MANUAL',
      description: 'Posto',
      originalDescription: null,
    })
    const res = await patch('Gasolina')
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId },
      data: { description: 'Gasolina' },
    })
  })

  it('descrição vazia volta o texto do banco', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: txId,
      source: 'PLUGGY',
      description: 'Almoço',
      originalDescription: 'PIX JOAO',
    })
    const res = await patch('   ')
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId },
      data: { description: 'PIX JOAO', descriptionLocked: false, originalDescription: null },
    })
  })

  it('descrição vazia em lançamento manual dá 400', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: txId,
      source: 'MANUAL',
      description: 'Gasolina',
      originalDescription: null,
    })
    const res = await patch('')
    expect(res.statusCode).toBe(400)
    expect(prismaMock.transaction.update).not.toHaveBeenCalled()
  })

  it('descrição de transação de outro usuário dá 404', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    const res = await patch('Almoço', userB)
    expect(res.statusCode).toBe(404)
    expect(prismaMock.transaction.update).not.toHaveBeenCalled()
  })

  const applyAll = (description: string) =>
    call(updateTransactionDescription, { method: 'PATCH', url, body: { description, applyToSimilar: true } })

  const descTx = {
    id: txId,
    accountId: uuid('acc'),
    amountCents: -150000,
    descriptionKey: 'financ veiculo',
    source: 'PLUGGY',
  }

  it('applyToSimilar renomeia as iguais (texto, valor e conta)', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      ...descTx,
      description: 'FINANC VEICULO 3/48',
      originalDescription: null,
    })
    prismaMock.transaction.findMany.mockResolvedValue([
      { id: pairId, source: 'PLUGGY', description: 'Carro', originalDescription: 'FINANC VEICULO 2/48' },
      { id: uuid('manual'), source: 'MANUAL', description: 'Carro', originalDescription: null },
    ])

    const res = await applyAll('Parcela do carro')

    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.findMany.mock.calls[0][0].where).toEqual({
      userId: userA,
      descriptionKey: 'financ veiculo',
      amountCents: -150000,
      accountId: descTx.accountId,
      id: { not: txId },
    })
    expect(prismaMock.transaction.update.mock.calls.map((c) => c[0])).toEqual([
      {
        where: { id: txId },
        data: { description: 'Parcela do carro', descriptionLocked: true, originalDescription: 'FINANC VEICULO 3/48' },
      },
      {
        where: { id: pairId },
        data: { description: 'Parcela do carro', descriptionLocked: true, originalDescription: 'FINANC VEICULO 2/48' },
      },
      { where: { id: uuid('manual') }, data: { description: 'Parcela do carro' } },
    ])
  })

  it('sem applyToSimilar não procura as iguais', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      ...descTx,
      description: 'FINANC VEICULO 3/48',
      originalDescription: null,
    })
    await patch('Parcela do carro')
    expect(prismaMock.transaction.findMany).not.toHaveBeenCalled()
    expect(prismaMock.transaction.update).toHaveBeenCalledTimes(1)
  })

  it('vazia com applyToSimilar volta o texto do banco nas iguais renomeadas', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      ...descTx,
      description: 'Parcela do carro',
      originalDescription: 'FINANC VEICULO 3/48',
    })
    prismaMock.transaction.findMany.mockResolvedValue([
      { id: pairId, source: 'PLUGGY', description: 'FINANC VEICULO 1/48', originalDescription: null },
    ])

    const res = await applyAll('')

    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.update).toHaveBeenCalledTimes(1)
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId },
      data: { description: 'FINANC VEICULO 3/48', descriptionLocked: false, originalDescription: null },
    })
  })
})

const recurrenceTx = {
  accountId: uuid('acc'),
  date: new Date('2026-10-15T00:00:00Z'),
  amountCents: -150000,
  description: 'Parcela do carro',
  descriptionKey: 'financ veiculo',
  isTransfer: false,
  source: 'PLUGGY',
  whatsappMessageId: null,
  recurrenceId: null,
}

describe('GET /transactions/:id/similar', () => {
  const get = (user?: string) =>
    call(getTransactionSimilar, { method: 'GET', url: `/transactions/${txId}/similar`, user })

  it('conta as iguais (texto, valor e conta) e acha o recorrente do dia', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ ...recurrenceTx, id: txId })
    prismaMock.transaction.count.mockResolvedValue(23)
    prismaMock.recurrence.findMany.mockResolvedValue([
      { id: uuid('r1'), status: 'SUGGESTED', dayRule: 'DAY_OF_MONTH', dayValue: 14 },
    ])

    const res = await get()

    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ similar: 23, canSaveRecurrence: true, recurrenceStatus: 'SUGGESTED' })
    expect(prismaMock.transaction.count.mock.calls[0][0].where).toEqual({
      userId: userA,
      descriptionKey: 'financ veiculo',
      amountCents: -150000,
      accountId: recurrenceTx.accountId,
      id: { not: txId },
    })
    // A conta não prende o recorrente: o mesmo texto e sentido em qualquer conta.
    expect(prismaMock.recurrence.findMany.mock.calls[0][0].where).toEqual({
      userId: userA,
      descriptionKey: 'financ veiculo',
      direction: 'OUT',
    })
  })

  it('transação vinculada mostra o recorrente do vínculo', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ ...recurrenceTx, id: txId, recurrenceId: uuid('r9') })
    prismaMock.transaction.count.mockResolvedValue(0)
    prismaMock.recurrence.findFirst.mockResolvedValue({ id: uuid('r9'), status: 'CONFIRMED', dayRule: 'DAY_OF_MONTH', dayValue: 1 })

    const res = await get()

    expect(res.json()).toMatchObject({ recurrenceStatus: 'CONFIRMED' })
    expect(prismaMock.recurrence.findFirst.mock.calls[0][0].where).toEqual({ id: uuid('r9'), userId: userA })
    expect(prismaMock.recurrence.findMany).not.toHaveBeenCalled()
  })

  it('transferência não pode virar recorrente', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ ...recurrenceTx, isTransfer: true })
    prismaMock.transaction.count.mockResolvedValue(0)
    const res = await get()
    expect(res.json()).toEqual({ similar: 0, canSaveRecurrence: false, recurrenceStatus: null })
    expect(prismaMock.recurrence.findMany).not.toHaveBeenCalled()
  })

  it('de outro usuário dá 404', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    const res = await get(userB)
    expect(res.statusCode).toBe(404)
    expect(prismaMock.transaction.findFirst.mock.calls[0][0].where).toEqual({ id: txId, userId: userB })
  })
})

describe('POST /transactions/:id/recurrence', () => {
  const post = () => call(saveTransactionRecurrence, { method: 'POST', url: `/transactions/${txId}/recurrence` })

  it('cria o recorrente confirmado com o nome, a conta, o valor e o dia da transação, já vinculado a ela', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ ...recurrenceTx, id: txId })
    prismaMock.recurrence.findMany.mockResolvedValue([
      // Outro dia do mês: é outra ocorrência, não esta.
      { id: uuid('r1'), status: 'CONFIRMED', dayRule: 'DAY_OF_MONTH', dayValue: 1 },
    ])

    const res = await post()

    expect(res.statusCode).toBe(204)
    expect(prismaMock.recurrence.create).toHaveBeenCalledWith({
      data: {
        userId: userA,
        accountId: recurrenceTx.accountId,
        description: 'Parcela do carro',
        descriptionKey: 'financ veiculo',
        direction: 'OUT',
        expectedAmountCents: 150000,
        dayRule: 'DAY_OF_MONTH',
        dayValue: 15,
        status: 'CONFIRMED',
        transactions: { connect: { id: txId } },
      },
    })
  })

  it('confirma e renomeia o recorrente que já existe, mesmo descartado, e vincula a transação', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ ...recurrenceTx, id: txId })
    prismaMock.recurrence.findMany.mockResolvedValue([
      { id: uuid('r1'), status: 'DISMISSED', dayRule: 'DAY_OF_MONTH', dayValue: 17 },
    ])

    const res = await post()

    expect(res.statusCode).toBe(204)
    expect(prismaMock.recurrence.update).toHaveBeenCalledWith({
      where: { id: uuid('r1') },
      data: { status: 'CONFIRMED', description: 'Parcela do carro', transactions: { connect: { id: txId } } },
    })
    expect(prismaMock.recurrence.create).not.toHaveBeenCalled()
  })

  it('lançamento do WhatsApp dá 400', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      ...recurrenceTx,
      source: 'MANUAL',
      whatsappMessageId: 'wamid.1',
    })
    const res = await post()
    expect(res.statusCode).toBe(400)
    expect(prismaMock.recurrence.create).not.toHaveBeenCalled()
  })
})

describe('PATCH /transactions/:id/transfer', () => {
  it('compra no cartão não pode ser marcada como transferência', async () => {
    prismaMock.transaction.findFirst
      .mockResolvedValueOnce({ id: txId, transferPairId: null, accountId: 'card', amountCents: -5000 })
      .mockResolvedValueOnce(null)
    prismaMock.account.findFirst.mockResolvedValue({ type: 'CREDIT' })

    const res = await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: true },
    })

    expect(res.statusCode).toBe(400)
    expect(res.json().message).toBe('Compra no cartão não pode ser marcada como transferência.')
    expect(prismaMock.transaction.updateMany).not.toHaveBeenCalled()
    expect(prismaMock.transaction.update).not.toHaveBeenCalled()
  })

  it('crédito no cartão (estorno, pagamento) pode ser marcado', async () => {
    prismaMock.transaction.findFirst
      .mockResolvedValueOnce({ id: txId, transferPairId: null, accountId: 'card', amountCents: 5000, date: new Date('2026-10-05T00:00:00Z') })
      .mockResolvedValueOnce(null)
    prismaMock.account.findFirst.mockResolvedValue({ type: 'CREDIT' })
    prismaMock.transaction.findMany.mockResolvedValue([])

    const res = await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: true },
    })

    expect(res.statusCode).toBe(204)
  })

  it('desmarcar uma compra no cartão continua permitido', async () => {
    prismaMock.transaction.findFirst
      .mockResolvedValueOnce({ id: txId, transferPairId: null, accountId: 'card', amountCents: -5000 })
      .mockResolvedValueOnce(null)
    prismaMock.account.findFirst.mockResolvedValue({ type: 'CREDIT' })
    prismaMock.transaction.findMany.mockResolvedValue([])

    const res = await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: false },
    })

    expect(res.statusCode).toBe(204)
  })

  it('desmarcar destrava e desfaz o par nos dois lados', async () => {
    prismaMock.transaction.findFirst
      .mockResolvedValueOnce({ id: txId, transferPairId: pairId })
      .mockResolvedValueOnce(null)
    prismaMock.transaction.findMany.mockResolvedValue([])

    const res = await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: false },
    })

    expect(res.statusCode).toBe(204)
    const args = prismaMock.transaction.updateMany.mock.calls[0][0]
    expect(args.where.id.in.sort()).toEqual([txId, pairId].sort())
    expect(args.data).toEqual({ isTransfer: false, transferLocked: true, transferPairId: null })
  })

  it('desmarcar um saque apaga o crédito SYSTEM da Carteira e recalcula o saldo', async () => {
    prismaMock.transaction.findFirst
      .mockResolvedValueOnce({ id: txId, transferPairId: pairId })
      .mockResolvedValueOnce({ id: pairId })
    prismaMock.transaction.findMany.mockResolvedValue([{ id: pairId, accountId: walletId }])
    prismaMock.transaction.aggregate.mockResolvedValue({ _sum: { amountCents: 0 } })

    const res = await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: false },
    })

    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.findMany.mock.calls[0][0].where).toEqual({
      id: { in: [txId, pairId] },
      userId: userA,
      source: 'SYSTEM',
    })
    expect(prismaMock.transaction.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [pairId] }, userId: userA },
    })
    expect(prismaMock.transaction.updateMany.mock.calls[0][0].where.id.in).toEqual([txId])
    expect(prismaMock.account.update).toHaveBeenCalledWith({
      where: { id: walletId },
      data: { balanceCents: 0 },
    })
  })

  it('o outro lado do par (que aponta para a transação) também é atualizado', async () => {
    prismaMock.transaction.findFirst
      .mockResolvedValueOnce({ id: txId, transferPairId: null })
      .mockResolvedValueOnce({ id: pairId })

    await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: true },
    })

    const args = prismaMock.transaction.updateMany.mock.calls[0][0]
    expect(args.where.id.in.sort()).toEqual([txId, pairId].sort())
    expect(args.data).toEqual({ isTransfer: true, transferLocked: true })
  })

  it('marcar sem par liga a outra perna: valor oposto, outra conta, até 3 dias', async () => {
    const otherId = uuid('other')
    prismaMock.transaction.findFirst
      .mockResolvedValueOnce({
        id: txId,
        transferPairId: null,
        accountId: uuid('caixa'),
        amountCents: -58000,
        date: new Date('2026-10-21T00:00:00Z'),
      })
      .mockResolvedValueOnce(null)
    prismaMock.transaction.findMany.mockResolvedValue([
      { id: otherId, date: new Date('2026-10-23T00:00:00Z') },
      { id: pairId, date: new Date('2026-10-21T00:00:00Z') },
    ])

    const res = await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: true },
    })

    expect(res.statusCode).toBe(204)
    const where = prismaMock.transaction.findMany.mock.calls[0][0].where
    expect(where).toMatchObject({
      userId: userA,
      accountId: { not: uuid('caixa') },
      amountCents: 58000,
      transferPairId: null,
      transferPairOf: null,
      date: {
        gte: new Date('2026-10-18T00:00:00Z'),
        lte: new Date('2026-10-24T00:00:00Z'),
      },
    })
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: txId, userId: userA },
      data: { isTransfer: true, transferLocked: true, transferPairId: pairId },
    })
    expect(prismaMock.transaction.update).toHaveBeenCalledWith({
      where: { id: pairId, userId: userA },
      data: { isTransfer: true, transferLocked: true, transferPairId: txId },
    })
    expect(prismaMock.transaction.updateMany).not.toHaveBeenCalled()
  })

  it('marcar sem outra perna marca só a transação', async () => {
    prismaMock.transaction.findFirst
      .mockResolvedValueOnce({
        id: txId,
        transferPairId: null,
        accountId: uuid('caixa'),
        amountCents: -58000,
        date: new Date('2026-10-21T00:00:00Z'),
      })
      .mockResolvedValueOnce(null)
    prismaMock.transaction.findMany.mockResolvedValue([])

    await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: true },
    })

    const args = prismaMock.transaction.updateMany.mock.calls[0][0]
    expect(args.where.id.in).toEqual([txId])
    expect(args.data).toEqual({ isTransfer: true, transferLocked: true })
  })

  it('transação de outro usuário dá 404', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    const res = await call(updateTransactionTransfer, {
      method: 'PATCH',
      url: `/transactions/${txId}/transfer`,
      body: { isTransfer: true },
      user: userB,
    })
    expect(res.statusCode).toBe(404)
  })
})

describe('POST /transactions', () => {
  function seedCreate() {
    prismaMock.account.findFirst.mockResolvedValue({ id: walletId })
    prismaMock.transaction.create.mockResolvedValue({
      id: txId,
      accountId: walletId,
      date: new Date('2026-10-10T00:00:00Z'),
      description: 'Padaria 123',
      amountCents: -1500,
      category: null,
      necessity: null,
      recurrenceId: null,
      installmentNumber: null,
      totalInstallments: null,
      descriptionLocked: false,
      categoryLocked: false,
      isTransfer: false,
      source: 'MANUAL',
      account: { name: 'Carteira', type: 'WALLET' },
    })
    prismaMock.transaction.aggregate.mockResolvedValue({ _sum: { amountCents: -1500 } })
  }
  const body = { date: '2026-10-10', description: 'Padaria 123', amountCents: -1500 }

  it('falha no alarme não derruba a criação', async () => {
    seedCreate()
    checkAlerts.mockRejectedValueOnce(new Error('alarme'))
    const res = await call(createManualTransaction, { method: 'POST', url: '/transactions', body, user: userB })
    expect(res.statusCode).toBe(201)
  })

  it('responde 201 sem esperar o alarme nem a fila', async () => {
    seedCreate()
    checkAlerts.mockReturnValueOnce(new Promise(() => {}))
    const res = await call(createManualTransaction, { method: 'POST', url: '/transactions', body, user: userB })
    expect(res.statusCode).toBe(201)
  })

  it('cria na Carteira como MANUAL e recalcula o saldo', async () => {
    prismaMock.account.findFirst.mockResolvedValue({ id: walletId })
    prismaMock.transaction.create.mockResolvedValue({
      id: txId,
      accountId: walletId,
      date: new Date('2026-10-10T00:00:00Z'),
      description: 'Padaria 123',
      amountCents: -1500,
      category: 'Restaurante',
      necessity: null,
      recurrenceId: null,
      installmentNumber: null,
      totalInstallments: null,
      descriptionLocked: false,
      categoryLocked: true,
      isTransfer: false,
      source: 'MANUAL',
      account: { name: 'Carteira', type: 'WALLET' },
    })
    prismaMock.transaction.aggregate.mockResolvedValue({ _sum: { amountCents: -1500 } })

    const res = await call(createManualTransaction, {
      method: 'POST',
      url: '/transactions',
      body: { date: '2026-10-10', description: 'Padaria 123', amountCents: -1500, category: 'Restaurante' },
    })

    expect(res.statusCode).toBe(201)
    expect(checkAlerts).toHaveBeenCalledWith(userA, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    expect(res.json().transaction.date).toBe('2026-10-10')
    const data = prismaMock.transaction.create.mock.calls[0][0].data
    expect(data).toMatchObject({
      userId: userA,
      accountId: walletId,
      source: 'MANUAL',
      status: 'POSTED',
      descriptionKey: 'padaria',
      amountCents: -1500,
      category: 'Restaurante',
    })
    expect(data.date).toEqual(new Date('2026-10-10T00:00:00Z'))
    expect(prismaMock.account.update).toHaveBeenCalledWith({
      where: { id: walletId },
      data: { balanceCents: -1500 },
    })
  })

  it('valor zero dá 400', async () => {
    const res = await call(createManualTransaction, {
      method: 'POST',
      url: '/transactions',
      body: { date: '2026-10-10', description: 'x', amountCents: 0 },
    })
    expect(res.statusCode).toBe(400)
  })

  it('data que não existe no calendário dá 400', async () => {
    for (const date of ['2026-02-31', '2026-13-01', '2026-00-10', '2025-02-29']) {
      const res = await call(createManualTransaction, {
        method: 'POST',
        url: '/transactions',
        body: { date, description: 'x', amountCents: -100 },
      })
      expect(res.statusCode, date).toBe(400)
    }
    expect(prismaMock.transaction.create).not.toHaveBeenCalled()
  })

  it('aceita 29 de fevereiro em ano bissexto', async () => {
    prismaMock.account.findFirst.mockResolvedValue({ id: walletId })
    prismaMock.transaction.create.mockResolvedValue({
      id: txId,
      accountId: walletId,
      date: new Date('2028-02-29T00:00:00Z'),
      description: 'x',
      amountCents: -100,
      category: null,
      necessity: null,
      recurrenceId: null,
      installmentNumber: null,
      totalInstallments: null,
      descriptionLocked: false,
      categoryLocked: false,
      isTransfer: false,
      source: 'MANUAL',
      account: { name: 'Carteira', type: 'WALLET' },
    })
    prismaMock.transaction.aggregate.mockResolvedValue({ _sum: { amountCents: -100 } })

    const res = await call(createManualTransaction, {
      method: 'POST',
      url: '/transactions',
      body: { date: '2028-02-29', description: 'x', amountCents: -100 },
    })
    expect(res.statusCode).toBe(201)
  })

  it('filtro de período com data impossível dá 400', async () => {
    const res = await call(getTransactions, { method: 'GET', url: '/transactions?from=2026-02-30' })
    expect(res.statusCode).toBe(400)
  })
})

describe('DELETE /transactions/:id', () => {
  it('apagar transação PLUGGY dá 400', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ id: txId, source: 'PLUGGY', accountId: walletId })
    const res = await call(deleteManualTransaction, { method: 'DELETE', url: `/transactions/${txId}` })
    expect(res.statusCode).toBe(400)
    expect(prismaMock.transaction.delete).not.toHaveBeenCalled()
  })

  it('apagar crédito SYSTEM da Carteira dá 400', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({ id: txId, source: 'SYSTEM', accountId: walletId })
    const res = await call(deleteManualTransaction, { method: 'DELETE', url: `/transactions/${txId}` })
    expect(res.statusCode).toBe(400)
  })

  it('apaga MANUAL e recalcula o saldo', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: txId,
      source: 'MANUAL',
      accountId: walletId,
      account: { type: 'WALLET' },
    })
    prismaMock.transaction.aggregate.mockResolvedValue({ _sum: { amountCents: null } })
    const res = await call(deleteManualTransaction, { method: 'DELETE', url: `/transactions/${txId}` })
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.delete).toHaveBeenCalledWith({ where: { id: txId } })
    expect(prismaMock.account.update).toHaveBeenCalledWith({
      where: { id: walletId },
      data: { balanceCents: 0 },
    })
  })

  it('apagar manual em conta de banco não recalcula saldo', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: txId,
      source: 'MANUAL',
      accountId: uuid('bank'),
      account: { type: 'BANK' },
    })
    const res = await call(deleteManualTransaction, { method: 'DELETE', url: `/transactions/${txId}` })
    expect(res.statusCode).toBe(204)
    expect(prismaMock.transaction.delete).toHaveBeenCalledWith({ where: { id: txId } })
    expect(prismaMock.transaction.aggregate).not.toHaveBeenCalled()
  })

  it('transação de outro usuário dá 404', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null)
    const res = await call(deleteManualTransaction, {
      method: 'DELETE',
      url: `/transactions/${txId}`,
      user: userB,
    })
    expect(res.statusCode).toBe(404)
  })
})

describe('GET /categories', () => {
  it('lista as categorias', async () => {
    const res = await call(getCategories, { method: 'GET', url: '/categories' })
    expect(res.statusCode).toBe(200)
    expect(res.json().categories).toContain('Mercado')
  })
})
