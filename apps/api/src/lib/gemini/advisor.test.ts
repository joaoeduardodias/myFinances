import { EMPTY_ONBOARDING_ANSWERS } from '@myfinances/core/onboarding'
import { describe, expect, it, vi } from 'vitest'

import type { AdvisorPack } from '../advisor/pack'
import { packPrompt } from '../advisor/pack'
import { answerQuestion, commentPurchase, writeSummary } from './advisor'
import { GeminiUnavailableError } from './client'

const PACK: AdvisorPack = {
  today: '2026-10-15',
  spendable: { availableCents: 123456, perDayCents: 5000, untilDate: '2026-11-05', windowEnd: '2026-11-05', noIncomeConfigured: false },
  payables: [{ dueDate: '2026-10-20', amountCents: 80000 }],
  categories: [{ category: 'Restaurante', spentCents: 30000, limitCents: 50000 }],
  months: [],
  categoryHistory: [],
  limitsKept: null,
  indicators: { months: [], incomeTrend: null, risingCategories: [] },
  goals: [],
  historyStartMonth: null,
  incomeIsSalary: false,
  profile: null,
}

function run(raw: object) {
  const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
    async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(raw) }] } }] }),
      ),
  )
  const deps = { fetch: fetchMock as unknown as typeof fetch, apiKey: 'k' }
  const sent = () => JSON.parse(fetchMock.mock.calls[0][1].body as string)
  return { deps, sent }
}

describe('writeSummary', () => {
  it('envia o pacote e devolve pontos limpos, no máximo 4', async () => {
    const { deps, sent } = run({
      points: ['  a  ', 'b', 'c', 'd', 'e', 'x'.repeat(200)],
    })
    const points = await writeSummary(PACK, deps)
    expect(points).toEqual(['a', 'b', 'c', 'd'])
    expect(sent().contents[0].parts).toEqual([{ text: packPrompt(PACK) }])
  })

  it('corta cada ponto em 160 caracteres', async () => {
    const { deps } = run({ points: ['x'.repeat(200)] })
    expect((await writeSummary(PACK, deps))[0]).toHaveLength(160)
  })

  it('lista vazia lança GeminiUnavailableError', async () => {
    const { deps } = run({ points: [] })
    await expect(writeSummary(PACK, deps)).rejects.toBeInstanceOf(GeminiUnavailableError)
  })

  it('JSON fora do formato lança GeminiUnavailableError', async () => {
    const { deps } = run({ nope: 1 })
    await expect(writeSummary(PACK, deps)).rejects.toBeInstanceOf(GeminiUnavailableError)
  })
})

describe('answerQuestion', () => {
  it('envia o pacote e a pergunta e devolve a resposta aparada e cortada', async () => {
    const { deps, sent } = run({ answer: `  ${'y'.repeat(2000)}  ` })
    const answer = await answerQuestion(PACK, 'Posso comprar um tênis?', deps)
    expect(answer.text).toHaveLength(1500)
    expect(answer.proposals).toEqual([])
    expect(sent().contents[0].parts).toEqual([
      { text: `${packPrompt(PACK)}\n\nPergunta: Posso comprar um tênis?` },
    ])
  })

  it('manda a conversa anterior antes da pergunta', async () => {
    const { deps, sent } = run({ answer: 'ok' })
    await answerQuestion(PACK, 'e no mês que vem?', deps, [
      { role: 'USER', text: 'como estou?' },
      { role: 'ASSISTANT', text: 'Atenção.' },
    ])
    expect(sent().contents[0].parts).toEqual([
      {
        text: `${packPrompt(PACK)}\n\nConversa até agora:\nPessoa: como estou?\nConsultor: Atenção.\n\nPergunta: e no mês que vem?`,
      },
    ])
  })

  it('a conversa anterior diz quais metas o consultor já propôs', async () => {
    const { deps, sent } = run({ answer: 'ok' })
    await answerQuestion(PACK, 'e então?', deps, [
      { role: 'USER', text: 'financio?' },
      {
        role: 'ASSISTANT',
        text: 'Atenção.',
        proposals: [{ kind: 'CATEGORY', category: 'Restaurante', targetCents: 20000 }],
      },
    ])
    expect(sent().contents[0].parts[0].text).toContain(
      'Consultor: Atenção.\n(Propôs a meta: Restaurante até R$ 200,00/mês)',
    )
  })

  it('devolve só as propostas de meta válidas', async () => {
    const { deps, sent } = run({
      answer: 'Corte Delivery.',
      goals: [
        { kind: 'CATEGORY', category: 'Delivery', targetReais: 300 },
        { kind: 'CATEGORY', category: 'Ifood', targetReais: 100 },
      ],
    })
    const answer = await answerQuestion(PACK, 'o que corto?', deps)
    expect(answer).toEqual({
      text: 'Corte Delivery.',
      proposals: [{ kind: 'CATEGORY', category: 'Delivery', targetCents: 30000 }],
    })
    expect(sent().generationConfig.responseJsonSchema.properties.goals.type).toBe('array')
  })

  it('não repete meta já ativa', async () => {
    const { deps } = run({ answer: 'ok', goals: [{ kind: 'SAVINGS', targetPercent: 20 }] })
    const pack = { ...PACK, goals: [{ target: { kind: 'SAVINGS' as const, targetPercent: 20 }, startMonth: '2026-10', months: [] }] }
    expect((await answerQuestion(pack, 'oi', deps)).proposals).toEqual([])
  })

  it('resposta vazia lança GeminiUnavailableError', async () => {
    const { deps } = run({ answer: '   ' })
    await expect(answerQuestion(PACK, 'oi', deps)).rejects.toBeInstanceOf(GeminiUnavailableError)
  })
})

describe('tempo de espera do consultor', () => {
  it('resumo e pergunta esperam até 60 s pelo Gemini', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')

    await writeSummary(PACK, run({ points: ['a'] }).deps)
    await answerQuestion(PACK, 'oi', run({ answer: 'ok' }).deps)

    expect(timeout.mock.calls).toEqual([[60_000], [60_000]])
    timeout.mockRestore()
  })
})

describe('commentPurchase', () => {
  const purchase = { description: 'TV', totalCents: 320_000, installments: 10, paymentMethod: 'CARD' as const }
  const result = {
    installmentCents: 32_000,
    spendable: { beforeCents: 50_000, afterCents: 18_000, untilDate: '2026-11-05', noIncomeConfigured: false },
    typicalSurplus: { beforeCents: 100_000, afterCents: 68_000 },
    wait: { months: 4, month: '2027-02' },
  }

  it('sends the computed numbers and returns the trimmed comment cut at 600 characters', async () => {
    const { deps, sent } = run({ comment: `  ${'a'.repeat(700)}  ` })

    const comment = await commentPurchase(PACK, purchase, result, deps)

    expect(comment).toBe('a'.repeat(600))
    const prompt = sent().contents[0].parts[0].text as string
    for (const piece of ['TV', 'R$ 3.200,00', '10x de R$ 320,00', 'cartão', 'R$ 500,00 → R$ 180,00', 'R$ 1.000,00 → R$ 680,00', '4 meses', 'fevereiro de 2027']) {
      expect(prompt).toContain(piece)
    }
    expect(JSON.stringify(sent().system_instruction)).toContain('não refaça contas')
  })

  it('an empty comment throws GeminiUnavailableError', async () => {
    const { deps } = run({ comment: '   ' })
    await expect(commentPurchase(PACK, purchase, result, deps)).rejects.toBeInstanceOf(GeminiUnavailableError)
  })
})

const PURCHASE = {
  purchase: { description: 'TV', totalCents: 320_000, installments: 10, paymentMethod: 'CARD' as const },
  result: {
    installmentCents: 32_000,
    spendable: { beforeCents: 50_000, afterCents: 18_000, untilDate: '2026-11-05', noIncomeConfigured: false },
    typicalSurplus: { beforeCents: 100_000, afterCents: 68_000 },
    wait: { months: 4, month: '2027-02' },
  },
}

describe('advice style', () => {
  const DIRECT =
    'Estilo pedido pela pessoa: direto e estratégico. Frases curtas; comece pelos riscos e pelo caminho mais rápido.'
  const EDUCATIONAL =
    'Estilo pedido pela pessoa: educativo e cauteloso. Explique as opções sem termos de mercado e sem pressa.'
  const withStyle = (adviceStyle: 'DIRECT' | 'EDUCATIONAL' | null): AdvisorPack => ({
    ...PACK,
    profile: { ...EMPTY_ONBOARDING_ANSWERS, adviceStyle },
  })
  const system = (sent: () => { system_instruction: { parts: { text: string }[] } }) =>
    sent().system_instruction.parts[0].text

  it.each([
    ['DIRECT', DIRECT],
    ['EDUCATIONAL', EDUCATIONAL],
  ] as const)('ends every system prompt with the %s sentence', async (style, sentence) => {
    const summary = run({ points: ['a'] })
    await writeSummary(withStyle(style), summary.deps)
    expect(system(summary.sent).endsWith(sentence)).toBe(true)

    const answer = run({ answer: 'ok' })
    await answerQuestion(withStyle(style), 'oi', answer.deps)
    expect(system(answer.sent).endsWith(sentence)).toBe(true)

    const comment = run({ comment: 'ok' })
    await commentPurchase(withStyle(style), PURCHASE.purchase, PURCHASE.result, comment.deps)
    expect(system(comment.sent).endsWith(sentence)).toBe(true)
  })

  it('adds no style sentence without a chosen style', async () => {
    const plain = run({ points: ['a'] })
    await writeSummary(PACK, plain.deps)
    const styled = run({ points: ['a'] })
    await writeSummary(withStyle(null), styled.deps)
    expect(system(styled.sent)).toBe(system(plain.sent))
    expect(system(plain.sent)).not.toContain('Estilo pedido')
  })
})
