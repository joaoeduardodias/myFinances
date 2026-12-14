# FINORA parte 7 — Planejamento e Relatórios: plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Planejamento" (tetos, renda prevista, margem, cronograma) no lugar de `/limites` e "Relatório do mês" (nota de saúde, 50/30/20, categorias contra o mês anterior, análise de 12 meses) no lugar de `/analise`, na web e no app.

**Architecture:** regras puras novas em `apps/api/src/lib/finance/{health-report,planning}.ts`; rota nova `GET /reports/month` e `GET /category-limits` ampliada; tipos, cliente e textos no `@myfinances/core`; páginas web renomeadas e reorganizadas; duas telas novas no app, abertas pelo Perfil.

**Tech Stack:** Fastify + Zod, Vitest, React + TanStack Query, Expo + RNTL, Biome.

**Spec:** `docs/superpowers/specs/2026-12-14-finora-planejamento-e-relatorios-design.md` (números entre parênteses são os itens dela).

## Global Constraints

- Dinheiro em centavos inteiros; mês `YYYY-MM`; data `YYYY-MM-DD` no fuso de São Paulo (`todayIso()` na API, `todayInSaoPaulo()` no core).
- Sem IA: nada aqui chama o Gemini; o cartão do consultor só mostra o resumo já guardado (16).
- Textos ao usuário em pt-BR; identificadores, testes e logs em inglês. Textos usados por web e app ficam no `core` (como `holdings-presentation.ts`).
- "Sobra" segue a Análise: `entrada − gasto`, com gasto = essencial + evitável + emergência + dívida + sem classificação (o investido não é gasto; por isso a sobra já contém o investido). O "Futuro" do 50/30/20 é `max(0, sobra)` — isso cumpre o "investido + o que sobrou" do item 13 sem contar o investido duas vezes.
- Mês fora dos 12 da janela → 400 "Mês fora dos últimos 12 meses." (`assertMonthInWindow`).
- Testes existentes de `limits.test.tsx` e `analysis.test.tsx` mudam de arquivo com a tela, mas todo cenário continua; só mudam rota e título que a spec mudou.
- RNTL 14: `render`/`fireEvent` async; `app/` só reexporta telas de `src/`.

## Review Focus

- Usuário sem recorrente de entrada, sem teto e sem transação no mês: Planejamento mostra "Cadastre o salário em Recorrentes" sem margem; Relatório sem nota ("Sem dados para a nota deste mês") e 50/30/20 "Sem entradas neste mês", sem NaN nem divisão por zero (Tasks 1, 4, 5).
- Mês com sobra negativa ou gasto maior que a entrada: parte Sobra = 0 ponto, Futuro = R$ 0, barra do 50/30/20 sem largura negativa e a soma das faixas pode passar de 100% sem quebrar o layout (Tasks 1, 5, 7).
- Primeiro mês da janela (sem mês anterior carregado): categorias sem variação (`previousCents: null` → sem rótulo), não "Nova" (Tasks 1, 3).
- Saldo das contas negativo (cheque especial) na Reserva: parte vale 0, nunca pontos negativos (Task 1).
- Empréstimo descontado em folha: fica fora do "Orçado" do Planejamento e da parte Dívidas (Task 2).

---

### Task 1: API — regras puras da nota, do 50/30/20, das categorias e da renda prevista

**Files:** Create `apps/api/src/lib/finance/health-report.ts` (+`.test.ts`), `apps/api/src/lib/finance/planning.ts` (+`.test.ts`).

**Interfaces (produz):**
- `type ScorePartKey = 'SURPLUS' | 'DEBTS' | 'LIMITS' | 'RESERVE'`
- `type ScoreMissing = 'NO_INCOME' | 'NO_LIMITS' | 'NO_ESSENTIAL'`
- `type ScorePart = { key: ScorePartKey; points: number | null; ratio: number | null; missing: ScoreMissing | null; asOfToday: boolean }` — `points` com uma casa decimal; `asOfToday` true em `DEBTS` e `RESERVE`.
- `healthScore(input: { incomeCents: number; spentCents: number; debtInstallmentsCents: number; limits: { limitCents: number; spentCents: number }[]; reserveCents: number; essentialMedianCents: number }): { total: number | null; parts: ScorePart[] }`
  - `linearPoints(value, zeroAt, fullAt)` (privada): 25 × posição de `value` entre `zeroAt` e `fullAt`, limitada a [0, 25]; serve nos dois sentidos (Dívidas tem `zeroAt` 0.40 > `fullAt` 0.15).
  - Sobra: ratio `(income − spent)/income`, 0 → 0 pt, 0.20 → 25. Dívidas: `installments/income`, 0.40 → 0, 0.15 → 25. Ambas `missing: 'NO_INCOME'` se `incomeCents <= 0`.
  - Tetos: ratio = dentro (`spent <= limit`) ÷ total, 0 → 0, 1 → 25; lista vazia → `NO_LIMITS`.
  - Reserva: ratio = `max(0, reserveCents) / essentialMedianCents` meses, 0 → 0, 6 → 25; mediana ≤ 0 → `NO_ESSENTIAL`.
  - `total` = `round(soma dos pontos ÷ (25 × partes com pontos) × 100)`; nenhuma parte → `null` (12).
- `budgetSplit(totals: AnalysisMonth-like { incomeCents, essentialCents, avoidableCents, emergencyCents, debtCents, unclassifiedCents }): { incomeCents; needsCents; wantsCents; futureCents; unclassifiedCents }` — needs = essencial + dívida + emergência, wants = evitável, future = `max(0, income − gasto)` (13).
- `compareCategories(current: CategoryTotal[], previous: CategoryTotal[] | null, limit = 5): { category: string | null; group: SpendGroup; totalCents: number; previousCents: number | null }[]` — as `limit` maiores do mês; `previous` null → `previousCents` null; categoria sem gasto no anterior → 0 (14).
- `spentOf(totals)`: soma dos cinco grupos (a mesma de `apps/web/src/lib/spent.ts`), exportada para a rota.
- Em `planning.ts`: `plannedMonthIncome(input: { month: string; recurrences: ProjectionRecurrence[]; transactions: ProjectionTx[] }): number | null` — recorrentes `direction: 'IN'` e `kind !== 'EXTERNAL'`; para cada `expectedDates(rec, primeiroDia, últimoDia)` soma o `amountCents` da transação de `findOccurrenceTx` ou, sem ela, `expectedAmountCents`; nenhum recorrente de entrada → `null` (6).

- [ ] Testes falhando, com valores exatos:
  - `healthScore`: tudo no máximo → 100; sobra 10% → Sobra 12,5; dívidas 27,5% → 12,5; 3 de 4 tetos → 18,75 (arredonda para 18,8); reserva 3 meses → 12,5; sobra negativa → 0; reserva com saldo negativo → 0; sem entrada → Sobra e Dívidas `NO_INCOME` e total proporcional às outras duas; sem tetos → `NO_LIMITS`; nada calculável → `total: null`.
  - `budgetSplit`: entrada 10.000, essencial 4.000, dívida 500, emergência 500, evitável 2.000, sem classificação 300 → needs 5.000, wants 2.000, future 2.700, unclassified 300; gasto > entrada → future 0.
  - `compareCategories`: ordena e corta em 5; `previous` null → todos `previousCents: null`; categoria nova → 0.
  - `plannedMonthIncome`: salário que já caiu por valor diferente soma o recebido; previsto ainda não caído soma o esperado; `EXTERNAL` e `OUT` ignorados; sem entrada → `null`.
- [ ] Implementar; `pnpm --filter @myfinances/api test`, lint e `tsc` passam.
- [ ] Commit `feat(api): regras da nota de saúde, 50/30/20 e renda prevista`.

### Task 2: API — `GET /reports/month` e resumo em `GET /category-limits`

**Files:** Create `apps/api/src/http/routes/reports/{get-month-report.ts,reports.test.ts,reports.integration.test.ts}`; Modify `apps/api/src/http/server.ts`, `apps/api/src/services/debts.ts`, `apps/api/src/http/routes/holdings/get-debts.ts`, `apps/api/src/http/routes/limits/get-category-limits.ts` (+`limits.test.ts`).

**Interfaces:**
- Consumes: Task 1; `loadAnalysisInput`, `annualAnalysis`, `closedMonths`, `monthlyCategorySpend`, `listDebts`, `loadFinanceSnapshot`, `assertMonthInWindow`, `monthQuerySchema`.
- `Debt` ganha `payrollDeduction: boolean` (Pluggy → false; à mão → `row.payrollDeduction`), também no schema de `get-debts.ts`.
- `GET /reports/month?month=YYYY-MM` (sem `month` = mês corrente), tag `Reports`, `operationId: 'getMonthReport'`, resposta:
  `{ month, previousMonth: string | null, partial: boolean, score: { total: number | null, parts: ScorePart[] }, split: BudgetSplit, categories: ComparedCategory[] }`.
  - `previousMonth` null quando o mês é o primeiro da janela; `partial` = mês corrente.
  - Entradas da nota: `incomeCents`/`spentCents` dos totais do mês (`annualAnalysis({ month })`); `debtInstallmentsCents` = soma de `monthlyPaymentCents` dos `listDebts` com `payrollDeduction` false; `limits` = categorias com `CategoryLimit` ativo (`status` ACTIVE e `limitCents` não nulo) e o gasto do mês por `monthlyCategorySpend`; `reserveCents` = saldos das contas `BANK` e `WALLET` do `loadFinanceSnapshot` + soma de `balanceCents` dos investimentos ativos; `essentialMedianCents` = mediana do `essentialCents` dos meses de `closedMonths(today, 6, firstDate)`.
- `GET /category-limits` ganha `plannedIncomeCents: number | null`, `debtInstallmentsCents: number`, `daysElapsed: number` (dia de hoje), `daysInMonth: number`.

- [ ] Testes falhando (unit com `prismaMock`, como `limits.test.ts`): mês inválido e fora da janela → 400; sem `month` → mês corrente com `partial: true`; primeiro mês da janela → `previousMonth: null`; folha fora de `debtInstallmentsCents` nas duas rotas; `category-limits` com os quatro campos novos. Integração (Postgres, `.env.e2e`): usuário B não vê nada do A em `/reports/month`; sem token → 401.
- [ ] Implementar e registrar a rota no `server.ts`.
- [ ] `pnpm --filter @myfinances/api test`, `test:integration`, lint e `tsc` passam.
- [ ] Commit `feat(api): relatório do mês e resumo do planejamento`.

### Task 3: Core — cliente, tipos e textos

**Files:** Create `packages/core/src/http/reports.ts`, `packages/core/src/planning-presentation.ts` (+`.test.ts`), `packages/core/src/report-presentation.ts` (+`.test.ts`); Modify `packages/core/src/http/limits.ts`, `packages/core/src/http/holdings.ts` (`payrollDeduction`), `packages/core/src/index.ts`.

**Interfaces (produz):**
- `getMonthReport(month?: string): Promise<MonthReport>` e os tipos espelhando a Task 2; `monthReportQueryKey(month: string | undefined)` = `['reports', 'month', month ?? 'current']`.
- `CategoryLimits` ganha os quatro campos da Task 2.
- `planningSummary(data: CategoryLimits): { plannedIncomeCents: number | null; budgetedCents: number; marginCents: number | null; limitsSpentCents: number; limitsTotalCents: number; usedShare: number | null }` — `budgetedCents` = tetos ativos + `debtInstallmentsCents`; `marginCents` null sem renda prevista (6).
- `limitTone(spentCents, limitCents): 'ok' | 'warning' | 'over'` — `warning` a partir de 0.9, `over` acima de 1 (7).
- `limitStatusText(spentCents, limitCents): string | null` — "Passou R$ X" acima do teto.
- `isPaceHigh({ spentCents, limitCents, daysElapsed, daysInMonth }): boolean` — `spent >= 0.5 × limit` e `spent > limit × daysElapsed ÷ daysInMonth` e `spent <= limit` (7); texto `paceText(day)` = "Ritmo alto para o dia D".
- `scoreLabel(total: number): 'Boa' | 'Atenção' | 'Frágil'` (≥ 80, 50–79, < 50) (12).
- `SCORE_PART_TEXT: Record<ScorePartKey, { title: string; target: string }>` — Sobra "20% ou mais da entrada", Dívidas "Parcelas até 15% da entrada", Tetos "Todas as categorias dentro do teto", Reserva "6 meses do essencial guardados"; `missingText(ScoreMissing)` = "Sem entradas no mês" / "Sem tetos ativos" / "Sem gasto essencial nos últimos 6 meses".
- `splitBands(split): { key: 'needs' | 'wants' | 'future'; label: string; share: number | null; target: string; withinTarget: boolean | null }[]` — rótulos "Necessidades", "Desejos", "Futuro"; alvos "teto 50%", "teto 30%", "mínimo 20%"; `share` null sem entrada (13).
- `variationText(totalCents, previousCents, previousMonth: string): string | null` — null se `previousCents` null; "Nova" se 0; "Estável" se |Δ| ≤ 5%; senão "+12% vs nov" / "−12% vs nov" (14).

- [ ] Testes falhando dos valores-limite: 0.9 vira `warning`, exatamente o teto ainda não é `over`; ritmo: dia 10 de 30 com 60% gasto → true; dia 25 de 30 com 60% → false (abaixo do ritmo); dia 5 de 30 com 40% → false (abaixo de 50%); 110% → false (já é "Passou"); 79 → "Atenção", 80 → "Boa"; variação 5% → "Estável", 6% → "+6% vs nov"; split sem entrada → `share: null`.
- [ ] Implementar; `pnpm --filter @myfinances/core test` e `tsc` passam.
- [ ] Commit `feat(core): planejamento e relatório do mês`.

### Task 4: Web — Planejamento

**Files:** `git mv apps/web/src/pages/limits.tsx apps/web/src/pages/planning.tsx` (e o teste para `planning.test.tsx`); Create `apps/web/src/components/planning/{planning-summary,limit-row,due-timeline}.tsx`; Modify `apps/web/src/router.tsx`, `apps/web/src/components/nav-items.ts`, `apps/web/src/components/app-sidebar.test.tsx`.

**Interfaces:** Consumes Task 3 (`planningSummary`, `limitTone`, `limitStatusText`, `isPaceHigh`, `paceText`) e `dashboardQuery()` para o cronograma.

- Rota `/planejamento`, título "Planejamento", item "Planejamento" (ícone `GaugeIcon`) no lugar de "Limites"; `/limites` → `<Navigate to="/planejamento" replace />` (4).
- Resumo: "Renda prevista", "Orçado", "Margem livre" (negativa: "Faltam R$ X" em `text-destructive`), barra "Dia D de N" com "% dos tetos gasto" (6).
- Tetos ativos com barra pelo `limitTone`, "Passou R$ X", aviso de ritmo; seção "Sugestões" com as `NEW`/`DECLINED` e as ações que já existem (7). A tabela continua ordenável.
- "Cronograma": `payables` + `nextIncome` do dashboard em ordem de data, e "Quanto posso gastar" (`availableCents`) no fim (8); link "Ver dívidas" para `/patrimonio` (9).

- [ ] Testes falhando em `planning.test.tsx` (cenários de `limits.test.tsx` preservados + novos): margem negativa mostra "Faltam"; sem renda prevista mostra "Cadastre o salário em Recorrentes" e não mostra margem; ritmo alto aparece; `/limites` redireciona; cronograma lista fatura e recebimento em ordem.
- [ ] Implementar; `pnpm --filter web test`, `pnpm lint` e `pnpm --filter web build` passam.
- [ ] Commit `feat(web): planejamento no lugar de limites`.

### Task 5: Web — Relatório do mês

**Files:** `git mv apps/web/src/pages/analysis.tsx apps/web/src/pages/report.tsx` (e o teste para `report.test.tsx`); Create `apps/web/src/components/report/{month-switcher,health-score-card,budget-split,top-categories}.tsx`; Modify `router.tsx`, `nav-items.ts`.

**Interfaces:** Consumes Task 3 (`getMonthReport`, `monthReportQueryKey`, `scoreLabel`, `SCORE_PART_TEXT`, `missingText`, `splitBands`, `variationText`) e o `AdvisorCard` que já existe.

- Rota `/relatorio`, título "Relatório do mês", item "Relatório" no lugar de "Análise"; `/analise` → `/relatorio` preservando `?month=` (10).
- Seletor com setas nos 12 meses (`?month=` como hoje); mês corrente com "Parcial" e o aviso "O mês ainda não fechou" (11).
- Nota: número, rótulo, anel e as quatro partes com pontos, alvo, "hoje" nas `asOfToday` e o motivo nas sem dado; sem nota → "Sem dados para a nota deste mês" (12).
- 50/30/20: barra de três faixas e a linha "Sem classificação: R$ X" (13). Principais categorias com variação e "Ver todas" rolando até a tabela (14).
- Abaixo, a Análise de hoje sem perder nada (15); o cartão do consultor do Início com "Conversar no Consultor" (16).

- [ ] Testes falhando em `report.test.tsx` (cenários de `analysis.test.tsx` preservados + novos): nota e partes; parte sem dado mostra o motivo; mês corrente "Parcial"; seta troca o `month` da consulta; `/analise?month=2026-11` cai em `/relatorio?month=2026-11`; 50/30/20 sem entrada.
- [ ] Implementar; testes, lint e build do web passam.
- [ ] Commit `feat(web): relatório do mês no lugar da análise`.

### Task 6: App — Planejamento

**Files:** Create `apps/mobile/src/planning/{planning-screen.tsx,planning-screen.test.tsx,limit-card.tsx,limit-edit-sheet.tsx,due-timeline.tsx}`, `apps/mobile/app/planning.tsx` (reexporta); Modify `apps/mobile/src/tabs/profile-screen.tsx` (+teste).

- Botão "Planejamento" no Perfil, como "Patrimônio e dívidas" (4). Mesmo conteúdo da Task 4: resumo, tetos com barra e ritmo, "Sugestões" com aceitar / mudar (folha com campo de valor) / recusar, cronograma em faixa horizontal e "Quanto posso gastar" (6–9).
- Mutations invalidam `['category-limits']` e `dashboardQuery().queryKey`.

- [ ] Testes falhando: Perfil leva a `/planning`; margem negativa; sem renda prevista; aceitar proposta chama `setCategoryLimit` com o valor proposto; recusar chama `declineCategoryLimit`.
- [ ] Implementar; `pnpm --filter mobile test` e `tsc` passam.
- [ ] Commit `feat(mobile): planejamento`.

### Task 7: App — Relatório do mês

**Files:** Create `apps/mobile/src/report/{report-screen.tsx,report-screen.test.tsx,health-score-card.tsx,budget-split.tsx,top-categories.tsx,month-chart.tsx,category-transactions-sheet.tsx,necessity-sheet.tsx}`, `apps/mobile/app/report.tsx`; Modify `profile-screen.tsx` (+teste).

- Botão "Relatório" no Perfil (10). Topo igual à Task 5 (11–14, 16, com o `advisor-summary-card` do Início).
- Abaixo, a Análise (15): indicadores, gráfico de 12 meses (mesma técnica de `src/home/flow-chart.tsx`), lista de categorias (maior primeiro) que abre a folha com as transações da categoria (`getAnalysisTransactions`), maiores gastos e evitáveis, e a folha de essencial/evitável por categoria (as mesmas chamadas do `necessity-settings-dialog` da web).

- [ ] Testes falhando: nota e partes; "Parcial" no mês corrente; seta troca o mês; tocar numa categoria abre a folha com as transações; trocar uma categoria para evitável chama a API e recarrega a análise.
- [ ] Implementar; testes e `tsc` do app passam.
- [ ] Commit `feat(mobile): relatório do mês`.

### Task 8: Docs

**Files:** `CLAUDE.md`.

- [ ] Em "Decisões de produto", uma linha para Planejamento (`/planejamento` substitui Limites: margem = renda prevista − tetos − parcelas fora da folha; ritmo alto por regra; cronograma até o próximo recebimento) e uma para o Relatório (`/relatorio` substitui Análise; nota em 4 partes de 25, dívidas e reserva com os números de hoje, parte sem dado sai e a nota fica proporcional; 50/30/20 com emergência e dívida em necessidades e futuro = sobra; sem PDF; decisão do João).
- [ ] `pnpm test`, `pnpm lint` e `pnpm build` na raiz passam.
- [ ] Commit `docs: planejamento e relatório no CLAUDE.md`.
