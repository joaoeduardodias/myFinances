# FINORA parte 2 — Início e Extrato — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Início e Extrato no desenho FINORA, no web e no app nativo, com Extrato unificado (contas, Carteira e cartões), fila de revisão por regra, CSV e olho de esconder valores.

**Architecture:** Toda regra fica na API: `GET /transactions` ganha filtros, totais e líquido por dia com um único construtor de `where` compartilhado com `GET /transactions/export`; `GET /transactions/review` monta a fila; `GET /dashboard` ganha `netWorthCents`. O `@myfinances/core` traz os tipos, as chamadas, a (de)serialização dos filtros e as funções puras de apresentação (valor escondido, rótulos de dia, saudação, ações por tipo de transação), usadas pelos dois apps. Web e app só desenham.

**Tech Stack:** Fastify + Prisma (Postgres), Vitest; `@myfinances/core` (ky); web Vite + React 19 + TanStack Query + Tailwind 4 + Recharts; mobile Expo SDK 58 + Expo Router + NativeWind 4 + jest-expo + RNTL 14; `expo-file-system` e `expo-sharing` (novos, do Expo).

**Spec:** `docs/superpowers/specs/2026-12-09-finora-inicio-e-extrato-design.md` (programa: `docs/superpowers/specs/2026-12-08-finora-programa-design.md`)

## Global Constraints

- Identificadores, nomes de teste novos, comentários técnicos e logs em inglês; textos de tela e mensagens de API para o usuário em pt-BR. Arquivos de teste da API já escritos em pt-BR podem receber casos novos em pt-BR para manter o arquivo consistente.
- Conventional Commits em pt-BR, imperativo.
- Sem SQL cru (regra `config/biome/no-raw-sql.grit`).
- "Quanto posso gastar", "A pagar" e o fluxo do mês não mudam de cálculo.
- Transferência fica fora de "Todos", de entradas, de saídas, do líquido e do líquido do dia.
- Página de 50; ordenação na API; toda tabela com `SortableHead`.
- Valor escondido: exatamente `R$ •••••` (também para negativos e no eixo/dicas do gráfico).
- Chave do olho no aparelho: `myfinances-hide-values` (web `localStorage`; app AsyncStorage, como o tema).
- CSV: BOM UTF-8, separador `;`, vírgula decimal, colunas `Data;Descrição;Conta;Tipo de conta;Categoria;Origem;Valor;Transferência`, limite 10.000 linhas.
- Fila de revisão: últimos 90 dias, até 50 itens por tipo, com o total de cada tipo.
- Testes existentes só mudam por texto ou layout pedido aqui; listar cada um no commit que o tocou.
- Sem dependência nova além de `expo-file-system` e `expo-sharing` no mobile.

## Review Focus

1. Busca com texto que é também valor ("42,50", "R$ 1.234,56", "42.5") ou com caracteres soltos ("%", "_", ",") — casa por texto e por valor exato sem erro; `%`/`_` são literais (o `contains` do Prisma escapa). Teste na Task 1.
2. Período invertido (`from` depois de `to`) na lista e no CSV — 400 "A data inicial deve ser antes da final.". Teste na Task 1 e na Task 2.
3. Descrição com `;`, aspas, quebra de linha ou começando com `=`, `+`, `-`, `@` no CSV — campo entre aspas, aspas dobradas e prefixo `'` contra injeção de fórmula. Teste na Task 2.
4. Na fila, duas transferências sem par que são a perna uma da outra: "Está certo" numa liga as duas e ambas saem da fila. Teste de integração na Task 3.
5. No app, trocar o filtro com a rolagem infinita na página 3 — a lista recomeça na página 1 do filtro novo, sem misturar itens. Teste na Task 12.

---

### Task 1: `GET /transactions` com cartão, filtros novos, totais e líquido por dia

**Files:**
- Create: `apps/api/src/http/routes/transactions/transaction-filters.ts`, `apps/api/src/lib/finance/search-amount.ts`
- Modify: `apps/api/src/http/routes/transactions/get-transactions.ts`, `apps/api/src/http/routes/transactions/transaction-schema.ts`
- Test: `apps/api/src/lib/finance/search-amount.test.ts`, `apps/api/src/http/routes/transactions/transaction-filters.test.ts`, `apps/api/src/http/routes/transactions/transactions.test.ts` (casos novos), `apps/api/src/http/routes/transactions/transactions-list.integration.test.ts`, `apps/api/src/http/routes/isolation.integration.test.ts` (caso novo)

**Interfaces:**
- Produces:
  ```ts
  // search-amount.ts
  export function parseSearchAmount(q: string): number | null // centavos > 0 ou null
  // transaction-filters.ts
  export const transactionFiltersQuery: z.ZodObject<...> // from, to, accountId (1..50 uuids, aceita repetido), accountType, category, kind, source, q
  export type TransactionFilters = z.infer<typeof transactionFiltersQuery>
  export function buildTransactionWhere(userId: string, f: TransactionFilters): Prisma.TransactionWhereInput
  export const TRANSACTION_SORTS // o SORTS atual, movido para cá
  ```
- `accountId`: `z.union([z.uuid(), z.array(z.uuid()).max(50)]).transform((v) => [v].flat()).optional()`.
- `accountType`: `z.enum(['BANK','CREDIT','WALLET'])` → `account: { type }`. Sem ele, todas as contas (sai o `type: { not: 'CREDIT' }`).
- `source`: `z.enum(['PLUGGY','MANUAL'])`; `PLUGGY` → `source in ['PLUGGY','SYSTEM']`.
- `q`: `trim()`, `max(100)`; vazio é ignorado. Casa `OR` de: `description contains q (mode: 'insensitive')`; `descriptionKey contains normalizeSearch(q)` quando o normalizado não for vazio (minúsculas, sem acento por NFD, espaços colapsados; o `descriptionKey` já é assim, e é o texto do banco); `amountCents in [c, -c]` quando `parseSearchAmount(q)` der `c`.
- `from > to` → `BadRequestError('A data inicial deve ser antes da final.')` (refine no schema).
- Os filtros de tipo continuam como hoje; `buildTransactionWhere` devolve tudo dentro de `AND` para os totais poderem somar condições sem sobrescrever `amountCents`/`isTransfer`.
- Resposta 200 ganha:
  - `totals: { incomeCents, expenseCents, netCents }`: `aggregate _sum amountCents` com `AND: [where, { isTransfer: false, amountCents: { gt: 0 } }]` e o mesmo com `lt: 0`; `expenseCents` é negativo; `netCents = income + expense`.
  - `days: { date: IsoDate, netCents: number }[]`: datas distintas da página, `groupBy(['date'])` com `AND: [where, { isTransfer: false, date: { in: pageDates } }]`; data só com transferências vem com `0`; mesma ordem em que aparecem na página.
- `transactionSchema`/`transactionSelect` ganham `necessity: z.enum(['ESSENTIAL','AVOIDABLE','EMERGENCY']).nullable()`, `recurrenceId: z.uuid().nullable()`, `installmentNumber`, `totalInstallments` (`z.number().int().nullable()`), `descriptionLocked: z.boolean()`. `account.type` vira `z.enum(['BANK','CREDIT','WALLET'])`.

- [ ] **Step 1: Write the failing tests**
  - `search-amount.test.ts`: `"42,50"→4250`, `"42.5"→4250`, `"R$ 42"→4200`, `"R$42"→4200`, `"1.234,56"→123456`, `"1.234"→123400`, `"0"→null`, `"abc"→null`, `","→null`, `"-42"→null`.
  - `transaction-filters.test.ts` (sobre `buildTransactionWhere`): `includes card accounts without accountType`; `accountType CREDIT filters by account type`; `source PLUGGY includes SYSTEM credits`; `q matches description, normalized key and exact amount`; `q without amount only matches text`; `ignores a blank q`; `several accountIds become an in filter`.
  - `transactions.test.ts`: `accepts repeated accountId`; `rejects more than 50 accountIds with 400`; `rejects an unknown accountType with 400`; `rejects from after to with 400 and the pt-BR message`; `returns the new transaction fields`.
  - `transactions-list.integration.test.ts` (Postgres real, usuário próprio criado e limpo no arquivo): conta, Carteira e cartão com transações em 3 dias, incluindo um pagamento de fatura marcado transferência nos dois lados e um estorno no cartão:
    - `totals cover the whole filter, not just the page` (60 transações → página 1 tem 50, `totals` soma as 60)
    - `day net covers the whole day when the page cuts it` (dia com 3 transações, 2 na página 1 e 1 na 2: `days` da página 1 traz o líquido das 3)
    - `card purchases are listed and the bill payment is not counted twice` (`totals.expenseCents` = compras do cartão + débitos da conta, sem o pagamento)
    - `card refund counts as income`
    - `q "cafe" finds "CAFÉ DO ZÉ"`; `q "42,50" finds the -4250 transaction`; `q "%" matches only descriptions with a literal percent`
  - `isolation.integration.test.ts`: `GET /transactions?accountId=<conta de A> as B returns nothing and zero totals`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test transaction search-amount` e `pnpm --filter @myfinances/api test:integration transactions-list` — Expected: FAIL (módulos e campos inexistentes)
- [ ] **Step 3: Implement** `search-amount.ts`, `transaction-filters.ts` e a rota com as três consultas novas em `Promise.all` com o `count`/`findMany`; o `groupBy` de `days` roda depois, com as datas da página
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS. Os testes atuais de `GET /transactions` que conferem o `where` com `type: { not: 'CREDIT' }` mudam só nesse ponto (listar no commit)
- [ ] **Step 5: Commit** `git commit -m "feat(api): extrato com cartões, busca, filtros por origem e tipo de conta e totais do filtro"`

---

### Task 2: `GET /transactions/export` (CSV)

**Files:**
- Create: `apps/api/src/http/routes/transactions/export-transactions.ts`, `apps/api/src/lib/csv.ts`
- Modify: `apps/api/src/http/server.ts` (registrar a rota; CORS com `exposedHeaders: ['Content-Disposition']`)
- Test: `apps/api/src/lib/csv.test.ts`, `apps/api/src/http/routes/transactions/export-transactions.test.ts`, `transactions-list.integration.test.ts` (caso novo), `isolation.integration.test.ts` (caso novo)

**Interfaces:**
- Consumes: `transactionFiltersQuery`, `buildTransactionWhere`, `TRANSACTION_SORTS` (Task 1)
- Produces:
  ```ts
  export function toCsv(header: string[], rows: string[][]): string // '﻿' + linhas com ';' e '\r\n'
  export function csvCell(value: string): string
  ```
- Querystring: `transactionFiltersQuery` + `sort`/`order` como na lista, com `from` e `to` obrigatórios.
- `count > 10_000` → `BadRequestError('Período grande demais para exportar. Escolha um período menor.')`, sem `findMany`.
- Linha: `Data` `DD/MM/AAAA`; `Conta` = nome da conta; `Tipo de conta` Conta/Cartão/Carteira; `Categoria` vazia se nula; `Origem` "Pluggy" (PLUGGY e SYSTEM) ou "Lançado à mão"; `Valor` com sinal, sem "R$" nem milhar (`-1234,56`); `Transferência` Sim/Não.
- `csvCell`: com `;`, `"`, `\r` ou `\n` → entre aspas com `"` dobrada; começando com `=`, `+`, `-` ou `@` → prefixo `'` (antes de aspear). `Valor` não passa pelo prefixo (é número).
- Cabeçalhos: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="extrato-<from>-a-<to>.csv"`.

- [ ] **Step 1: Write the failing tests**
  - `csv.test.ts`: `starts with the BOM and joins with semicolons and CRLF`; `quotes cells with semicolon, quote and newline`; `prefixes formula-like cells with an apostrophe`.
  - `export-transactions.test.ts` (prisma mockado): `returns the csv with the brazilian format and the file name`; `requires from and to`; `rejects more than 10000 rows with 400 without loading them`; `rejects from after to`; `401 without token`.
  - integração: `exports the same rows and order as the list for the same filters`.
  - isolamento: `GET /transactions/export as B never includes A's rows`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test csv export-transactions` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(api): exporta o extrato filtrado em CSV"`

---

### Task 3: `GET /transactions/review`

**Files:**
- Create: `apps/api/src/http/routes/transactions/get-transaction-review.ts`
- Modify: `apps/api/src/http/server.ts`
- Test: `apps/api/src/http/routes/transactions/transaction-review.test.ts`, `apps/api/src/http/routes/transactions/transaction-review.integration.test.ts`, `isolation.integration.test.ts` (caso novo)

**Interfaces:**
- Consumes: `transactionSchema`, `transactionSelect`, `serializeTransaction` (Task 1); `recurrenceSchema` e o serializador de `recurrences/recurrence-schema.ts` (reusar o que `GET /recurrences` usa)
- Resposta 200:
  ```ts
  {
    recurrences: { total: number; items: Recurrence[] }   // status SUGGESTED, sem limite de data
    transfers: { total: number; items: Transaction[] }    // isTransfer, transferPairId null, transferPairOf null, transferLocked false, date >= hoje - 90
    uncategorized: { total: number; items: Transaction[] } // category null, isTransfer false, date >= hoje - 90
  }
  ```
- Hoje por `todayIso()`; `items` com `take: 50`, ordenados por data desc (recorrentes por `createdAt` desc).
- Sem ações novas: o cliente usa `PATCH /transactions/:id/transfer` (`true` = "Está certo", que liga a outra perna ou trava a marca; `false` = "Não é transferência"), `PATCH /recurrences/:id` com `status: 'CONFIRMED'`, `POST /recurrences/:id/dismiss` e `PATCH /transactions/:id/category`.
- Registrar antes de qualquer rota `/transactions/:id` que pudesse capturar `review` (conferir a ordem no `server.ts`).

- [ ] **Step 1: Write the failing tests**
  - unitário (mock): `returns the three groups with totals`; `limits each group to 50 items`; `401 without token`.
  - integração (Postgres real): `confirmed transfer leaves the queue and does not come back` (PATCH true sem outra perna → some de `transfers`; nova chamada não traz); `two unpaired legs of each other: confirming one pairs both and both leave`; `unmarked transfer leaves the queue`; `dismissed suggestion leaves the queue`; `categorized transaction leaves the queue`; `transactions older than 90 days are not listed`.
  - isolamento: `GET /transactions/review as B never lists A's items` (A com uma sugestão, uma transferência sem par e uma sem categoria).
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test transaction-review` — Expected: FAIL
- [ ] **Step 3: Implement** (seis consultas em `Promise.all`: `count` e `findMany` de cada grupo)
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(api): fila de revisão do extrato por regra"`

---

### Task 4: Patrimônio no painel

**Files:**
- Modify: `apps/api/src/http/routes/dashboard/get-dashboard.ts`
- Test: `apps/api/src/http/routes/dashboard/dashboard.test.ts`

**Interfaces:**
- Produces: `netWorthCents: z.number().int()` = `banks.totalCents − cards.totalCents` do `accountsOverview` (conferir o sinal de `cards.totalCents` no `accounts-overview.ts`: se a fatura vier positiva, subtrai; se vier negativa, soma — o teste fixa o resultado).

- [ ] **Step 1: Write the failing test** `net worth is accounts plus wallet minus card bills` (conta 5.000,00 + Carteira 100,00, cartão com fatura de 900,00 → `netWorthCents: 420_000`)
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test dashboard` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(api): patrimônio no painel"`

---

### Task 5: Core — chamadas, tipos e filtros do Extrato

**Files:**
- Modify: `packages/core/src/http/transactions.ts`, `packages/core/src/http/dashboard.ts`, `packages/core/src/index.ts`, `packages/core/src/queries.ts`
- Create: `packages/core/src/statement-filters.ts`, `packages/core/src/http/review.ts`
- Test: `packages/core/src/statement-filters.test.ts`, `packages/core/src/http/transactions.test.ts`, `packages/core/src/http/review.test.ts`, `packages/core/src/queries.test.ts` (casos novos)

**Interfaces:**
- Consumes: rotas das Tasks 1–4
- Produces:
  ```ts
  // statement-filters.ts
  export type AccountTypeFilter = 'BANK' | 'CREDIT' | 'WALLET'
  export type SourceFilter = 'PLUGGY' | 'MANUAL'
  export interface StatementFilters {
    from: IsoDate; to: IsoDate
    accountIds: string[]
    accountType?: AccountTypeFilter
    category?: string        // nome ou 'none'
    source?: SourceFilter
    kind?: TransactionKind
    q?: string
    page: number
    sort: Sort<TransactionSortColumn>
  }
  export function parseStatementFilters(params: URLSearchParams, today: IsoDate): StatementFilters
  export function statementFiltersToParams(f: StatementFilters, today: IsoDate): URLSearchParams
  export function shiftMonth(f: StatementFilters, delta: number): StatementFilters // mês inteiro anterior/seguinte ao de `from`, página 1
  ```
  `parseStatementFilters`: padrão é o mês de `today`, `page` 1, `date desc`; valores desconhecidos de enum são ignorados; `accountId` repetido vira `accountIds`; `from > to` troca as duas. `statementFiltersToParams` omite o que é padrão (o mês corrente inteiro, página 1, `date desc`), para a URL do web ficar limpa; as chaves são as da API (`from`, `to`, `accountId`, `accountType`, `category`, `source`, `kind`, `q`, `page`, `sort`, `order`).
  ```ts
  // transactions.ts
  export interface Transaction { /* atual + */ accountId: string; necessity: TransactionNecessity | null; recurrenceId: string | null; installmentNumber: number | null; totalInstallments: number | null; descriptionLocked: boolean; categoryLocked: boolean }
  export interface TransactionsPage { transactions: Transaction[]; page: number; totalPages: number; totals: { incomeCents: number; expenseCents: number; netCents: number }; days: { date: IsoDate; netCents: number }[] }
  export function listTransactions(f: StatementFilters): Promise<TransactionsPage> // substitui a versão com TransactionFilters
  export function exportTransactions(f: StatementFilters): Promise<{ fileName: string; bytes: Uint8Array }>
  ```
  `exportTransactions` lê `arrayBuffer()` (o `text()` do fetch tira o BOM) e o nome do `Content-Disposition`, com `extrato.csv` se faltar. `TransactionFilters` sai; `TransactionNecessity` passa a ser exportado de `transactions.ts` e reexportado por `analysis.ts`.
  ```ts
  // review.ts
  export interface TransactionReview { recurrences: { total: number; items: Recurrence[] }; transfers: { total: number; items: Transaction[] }; uncategorized: { total: number; items: Transaction[] } }
  export function getTransactionReview(): Promise<TransactionReview>
  export function confirmRecurrence(id: string): Promise<void> // PATCH recurrences/:id { status: 'CONFIRMED' }
  // queries.ts
  export function transactionReviewQuery(): { queryKey: ['transaction-review']; queryFn }
  export function transactionsQueryKey(f: StatementFilters): ['transactions', StatementFilters]
  ```
  `Dashboard` ganha `netWorthCents: number`.

- [ ] **Step 1: Write the failing tests**
  - filtros: `defaults to the current month, page 1, newest first`; `round-trips every field through params`; `omits defaults from params`; `reads repeated accountId`; `ignores unknown kind, source and accountType`; `swaps an inverted period`; `shiftMonth goes to the whole previous month from a custom period`; `shiftMonth crosses the year`.
  - http (fetch falso, como `client.test.ts`): `listTransactions sends repeated accountId and every filter`; `exportTransactions keeps the BOM and reads the file name`; `exportTransactions falls back to extrato.csv`; `getTransactionReview calls GET transactions/review`; `confirmRecurrence patches the status`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/core test` — Expected: FAIL
- [ ] **Step 3: Implement**; trocar o uso de `listTransactions` em `apps/web/src/pages/transactions.tsx` para `parseStatementFilters`/`statementFiltersToParams` sem mudar a tela (a tela nova vem na Task 9)
- [ ] **Step 4: Run** `pnpm --filter @myfinances/core test && pnpm --filter @myfinances/core typecheck && pnpm --filter web test && pnpm --filter web build && pnpm --filter mobile build` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(core): filtros, exportação e fila de revisão do extrato"`

---

### Task 6: Core — apresentação compartilhada

**Files:**
- Modify: `packages/core/src/format.ts`, `packages/core/src/period.ts`, `packages/core/src/index.ts`
- Create: `packages/core/src/transaction-actions.ts`
- Test: `packages/core/src/format.test.ts`, `packages/core/src/period.test.ts`, `packages/core/src/transaction-actions.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const HIDDEN_MONEY = 'R$ •••••'
  export function formatBRL(cents: number, options?: { hidden?: boolean }): string
  export function formatDayLabel(date: IsoDate, today: IsoDate): string // 'Hoje' | 'Ontem' | '05 de novembro' (com ano se for outro ano: '05 de novembro de 2025')
  export function formatTimeAgo(iso: string, now: Date): string // 'agora' (<1 min), 'há N min', 'há N h', 'há N dias' ('há 1 dia')
  export function greeting(now: Date): string // hora em São Paulo: <12 'Bom dia', <18 'Boa tarde', senão 'Boa noite'
  export function dueLabel(dueDate: IsoDate, today: IsoDate): string // 'hoje', 'amanhã', 'em N dias', 'vencida há N dias' ('vencida ontem')
  export function monthProgress(today: IsoDate): { day: number; daysInMonth: number }
  export interface TransactionActions { description: boolean; category: boolean; recurrence: boolean; necessity: boolean; transfer: boolean; remove: boolean }
  export function transactionActions(t: Pick<Transaction, 'amountCents' | 'isTransfer' | 'source' | 'account'>): TransactionActions
  ```
  Regras de `transactionActions` (spec, "Detalhe"): `description` sempre; `category` e `recurrence` se não for transferência; `necessity` se `amountCents < 0` e não for transferência; `transfer` se não for compra/estorno no cartão sem ser transferência (`account.type !== 'CREDIT' || isTransfer`: o pagamento da fatura do lado do cartão pode ser desmarcado); `remove` só `source === 'MANUAL'`.

- [ ] **Step 1: Write the failing tests**
  - `formatBRL(-4250, { hidden: true }) === 'R$ •••••'`; sem opção, igual a hoje.
  - `formatDayLabel`: hoje, ontem, mesmo ano, outro ano, virada do ano (`2026-01-01` com hoje `2026-01-02` → 'Ontem').
  - `formatTimeAgo`: 30 s, 5 min, 2 h, 1 dia, 3 dias.
  - `greeting`: 11:59 → Bom dia, 12:00 → Boa tarde, 18:00 → Boa noite, 02:00 UTC (23:00 em SP) → Boa noite.
  - `dueLabel`: hoje, amanhã, em 5 dias, vencida ontem, vencida há 3 dias.
  - `monthProgress('2026-02-10')` → `{ day: 10, daysInMonth: 28 }`.
  - `transactionActions`: um caso por tipo — débito em conta, crédito em conta, transferência em conta, compra no cartão, estorno no cartão, pagamento de fatura no cartão (transferência), lançamento manual na Carteira, crédito SYSTEM da Carteira.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/core test` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/core test && pnpm --filter @myfinances/core lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(core): formatação de valor escondido, datas relativas e ações por transação"`

---

### Task 7: Web — olho de esconder valores

**Files:**
- Create: `apps/web/src/components/hide-values.tsx`
- Modify: `apps/web/src/main.tsx` (ou onde ficam os providers), `apps/web/src/components/monthly-flow.tsx` (eixo e dicas)
- Test: `apps/web/src/components/hide-values.test.tsx`

**Interfaces:**
- Consumes: `formatBRL(..., { hidden })` (Task 6)
- Produces: `HideValuesProvider`; `useHideValues(): { hidden: boolean; toggle(): void; money(cents: number): string }`; `HideValuesToggle` (botão de ícone, `aria-label` "Esconder valores"/"Mostrar valores", `aria-pressed={hidden}`).

- [ ] **Step 1: Write the failing tests** `starts showing values`; `toggle hides and persists in localStorage`; `restores the hidden state after a remount`; `button has the label and pressed state for each state`
- [ ] **Step 2: Run** `pnpm --filter web test hide-values` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(web): olho para esconder valores"`

---

### Task 8: Web — Início FINORA

**Files:**
- Modify: `apps/web/src/pages/home.tsx`, `apps/web/src/components/accounts-overview.tsx`, `apps/web/src/components/payables-overview.tsx`, `apps/web/src/components/monthly-flow.tsx`, `apps/web/src/components/advisor-card.tsx` (só o fundo com o gradiente `ai-from → ai-to`)
- Create: `apps/web/src/components/home/home-header.tsx`, `apps/web/src/components/home/net-worth-card.tsx`
- Test: `apps/web/src/pages/home.test.tsx`

**Interfaces:**
- Consumes: `getDashboard` (com `netWorthCents`), `listConnections`, `getProfile`, `greeting`, `formatTimeAgo`, `dueLabel`, `monthProgress`, `useHideValues`, `statementFiltersToParams`
- Ordem das seções, larguras e regras: spec, "Início (web e app)". Pontos que a spec deixa para cá:
  - Saudação com o primeiro nome do `getProfile` (`queryKey: ['profile']`); sem perfil carregado, só a saudação.
  - Status: `N contas conectadas via Pluggy · sincronizado há X` (`N` = conexões; `X` = `formatTimeAgo` do `lastSyncedAt` mais recente); sem conexões: "Nenhuma conta conectada" com link para Conexões; alguma com `lastError`: "Uma conexão precisa de atenção" com link para `/conexoes`.
  - Resultado do mês: `creditCents − debitCents − cardCents` do último item de `flow`, selo `+R$ X este mês` (sinal `−` se negativo).
  - Carrossel: card de banco leva a `/transacoes?<statementFiltersToParams({accountIds: ids do grupo})>`; card de cartão a `?accountId=<id>`.
  - Todo valor em reais passa por `money()` do olho.
- [ ] **Step 1: Write the failing tests** (o arquivo atual mantém avisos, erro com "Tentar novamente", sincronizar ao abrir e no botão; ajustar só textos/papéis que o layout novo mudou)
  - `greets with the first name`; `shows the connection status with the last sync`; `shows the attention notice when a connection has an error`; `shows the net worth and the month result`; `bank card links to the statement filtered by its accounts`; `card links to the statement filtered by the card`; `shows elapsed days and how much can be spent per day`; `lists payables with due label and type`; `eye hides every money value on the page` (nenhum texto casa `/R\$\s?\d/`).
- [ ] **Step 2: Run** `pnpm --filter web test home` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web build && pnpm --filter web lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(web): Início no desenho FINORA"` (listar testes ajustados)

---

### Task 9: Web — Extrato: lista, filtros, busca, totais e exportar

**Files:**
- Modify: `apps/web/src/pages/transactions.tsx`
- Create: `apps/web/src/components/statement/statement-toolbar.tsx` (mês/período, exportar, status), `statement-filters.tsx` (busca e chips), `statement-summary.tsx`, `statement-day-list.tsx`, `statement-table.tsx`, `category-icon.tsx`
- Test: `apps/web/src/pages/transactions.test.tsx`

**Interfaces:**
- Consumes: `parseStatementFilters`, `statementFiltersToParams`, `shiftMonth`, `listTransactions`, `exportTransactions`, `formatDayLabel`, `useHideValues`, `useIsMobile`, `getDashboard` (chips por banco/cartão: `banks.groups` e `cards.items`), `listCategories`
- Filtros na URL só por `statementFiltersToParams`; mudar filtro volta à página 1. Busca com atraso de 300 ms antes de ir à URL.
- `useIsMobile()` → `StatementDayList`; senão `StatementTable` (colunas atuais + Origem; ações rápidas de categoria e transferência continuam).
- Selos: origem ("Pluggy"/"Lançado à mão"), "Recorrente" com `recurrenceId`, "Transferência", parcela `n/N` quando `installmentNumber` e `totalInstallments`.
- `category-icon.tsx`: mapa nome da categoria → ícone `lucide-react`, com padrão para as sem ícone.
- Exportar: `Blob([bytes], { type: 'text/csv;charset=utf-8' })`, link temporário com `download=fileName`; erro → toast com a mensagem da API (`getApiErrorMessage`).
- Rodapé: "Todas as N transações do período" só na última página; "Atualizado via Pluggy há X" pelo `lastSyncedAt` mais recente.
- [ ] **Step 1: Write the failing tests** (os casos atuais continuam: filtros na URL, ordenação, apagar manual com confirmação, transferências fora de "Todos")
  - `lists card purchases with the card account type`; `search updates the URL and the request`; `bank chip filters by all accounts of the bank`; `account type, source and kind filters go to the URL`; `previous month arrow loads the previous month`; `custom period sends from and to`; `shows income, expense and net of the filter`; `groups by day with the day net on mobile`; `shows the origin column on desktop`; `export downloads the csv with the file name`; `export shows the API message when the period is too big`; `eye hides totals, day nets and amounts`.
- [ ] **Step 2: Run** `pnpm --filter web test transactions` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web build && pnpm --filter web lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(web): extrato unificado com busca, filtros, totais e CSV"`

---

### Task 10: Web — detalhe da transação e fila de revisão

**Files:**
- Modify: `apps/web/src/components/transaction-dialog.tsx` (extrair os campos e o salvar para reuso; o diálogo da Análise continua igual)
- Create: `apps/web/src/components/statement/transaction-detail-dialog.tsx`, `apps/web/src/components/statement/review-card.tsx`, `apps/web/src/components/statement/review-dialog.tsx`
- Modify: `apps/web/src/pages/transactions.tsx` (abrir o detalhe ao clicar na linha/item; card de revisão; "Novo lançamento" com `ManualTransactionDialog`)
- Test: `apps/web/src/components/statement/transaction-detail-dialog.test.tsx`, `apps/web/src/components/statement/review-dialog.test.tsx`; `apps/web/src/pages/analysis.test.tsx` deve passar sem alteração

**Interfaces:**
- Consumes: `transactionActions`, `transactionReviewQuery`, `confirmRecurrence`, `dismissRecurrence`, `setTransactionTransfer`, `setTransactionCategory`, `deleteTransaction`, e as chamadas que o `TransactionDialog` já usa
- Detalhe: mostra só as ações de `transactionActions(t)`; descrição e categoria com a confirmação de "iguais" de hoje; apagar com confirmação ("Apagar este lançamento?").
- Revisão: card "Para revisar (N)" (N = soma dos `total`) só com N > 0; diálogo item a item, grupo por grupo; "Revisar depois" passa ao próximo sem gravar; cada ação invalida `transaction-review`, `transactions` e `dashboard`. Textos: recorrente "Confirmar"/"Descartar"; transferência "Está certo"/"Não é transferência"; sem categoria: seletor + "Salvar".
- [ ] **Step 1: Write the failing tests**
  - detalhe, um caso por tipo da Task 6 conferindo quais controles aparecem; `saving description and category asks about identical ones`; `deletes a manual entry after confirming`; `marks a bank debit as transfer`.
  - revisão: `hides the card when the queue is empty`; `shows the total count`; `confirming a transfer calls PATCH true and moves to the next item`; `"Não é transferência" calls PATCH false`; `confirms and dismisses a suggested recurrence`; `choosing a category saves it`; `review later skips without saving`.
- [ ] **Step 2: Run** `pnpm --filter web test transaction-detail review` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web build && pnpm --filter web lint` — Expected: PASS
- [ ] **Step 5: Verificação visual pelo João** com `pnpm dev`: Início e Extrato no celular (DevTools) e na tela larga, nos dois temas, com e sem o olho.
- [ ] **Step 6: Commit** `git commit -m "feat(web): detalhe da transação e fila de revisão no extrato"`

---

### Task 11: App — olho e Início

**Files:**
- Create: `apps/mobile/src/components/hide-values.tsx`, `apps/mobile/src/home/` (cabeçalho, patrimônio, carrossel de contas, consultor, fluxo com barras em `View`, próximos compromissos), `apps/mobile/src/home/home-screen.test.tsx`
- Modify: `apps/mobile/src/tabs/home-screen.tsx` (vira a tela nova; o teste antigo `home-screen.test.tsx` passa para `src/home/` e é ampliado), `apps/mobile/src/auth/auth-app.tsx` (provider do olho junto do tema)
- Test: `apps/mobile/src/components/hide-values.test.tsx`

**Interfaces:**
- Consumes: as mesmas da Task 8; `useTheme` para cores do gráfico
- Produces: `HideValuesProvider`, `useHideValues()` com a mesma forma do web (Task 7), guardado em AsyncStorage `myfinances-hide-values`.
- Mesmas seções e regras da Task 8. Card do consultor: o resumo de `getAdvisor` (o que o card do web mostra) e "Conversar com o consultor" leva à aba Consultor (`router.push('/advisor')`). Tocar num banco/cartão: `router.push({ pathname: '/statement', params: { accountId: ids } })`. Sincroniza ao abrir; botão força; puxar para atualizar refaz painel e conexões.
- [ ] **Step 1: Write the failing tests** — olho: `starts showing`, `persists`, `restores`. Início: os 3 casos atuais (saldos, erro com "Tentar de novo", vazio) + os mesmos da Task 8 + `pull to refresh refetches` + `advisor card opens the advisor tab`.
- [ ] **Step 2: Run** `pnpm --filter mobile test` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter mobile test && pnpm --filter mobile build && pnpm --filter mobile lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(mobile): Início FINORA com olho de esconder valores"`

---

### Task 12: App — Extrato: lista, filtros, rolagem infinita e exportar

**Files:**
- Create: `apps/mobile/src/statement/statement-screen.tsx`, `statement-filters.tsx` (busca, chips, folha de filtros), `statement-day-list.tsx`, `period-picker.tsx`, `category-icon.tsx`, `export-statement.ts`, `apps/mobile/src/statement/statement-screen.test.tsx`, `export-statement.test.ts`
- Modify: `apps/mobile/app/(tabs)/statement.tsx` (reexporta a tela nova), `apps/mobile/src/tabs/placeholder-screen.tsx` (sai o `StatementScreen` provisório e o caso dele em `placeholder-screens.test.tsx`), `apps/mobile/package.json` (`npx expo install expo-file-system expo-sharing`)

**Interfaces:**
- Consumes: Tasks 5 e 6; `useHideValues` (Task 11)
- Estado dos filtros: `StatementFilters` em `useState`, iniciado por `parseStatementFilters` a partir dos params da rota (`useLocalSearchParams`, para o salto vindo do Início).
- `useInfiniteQuery({ queryKey: transactionsQueryKey({ ...filters, page: 1 }), initialPageParam: 1, getNextPageParam: (last) => last.page < last.totalPages ? last.page + 1 : undefined })`; `SectionList` por dia, `onEndReached` busca a próxima; `days` de cada página dá o líquido do cabeçalho (o mesmo dia em duas páginas usa o da página mais nova, que é igual). `RefreshControl` refaz.
- `exportStatement(f: StatementFilters): Promise<void>` em `export-statement.ts`: `exportTransactions` → `new File(Paths.cache, fileName).write(bytes)` → `Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Exportar extrato' })`; sem compartilhamento disponível → erro "Não foi possível compartilhar neste aparelho."
- [ ] **Step 1: Write the failing tests** (mocks só em `expo-sharing`/`expo-file-system` e na API)
  - `groups transactions by day with the day net`; `loads the next page at the end of the list`; `changing a filter on page 3 restarts at page 1 without mixing items`; `search sends q`; `bank chip filters by its accounts`; `opens filtered by the accounts received from Home`; `shows totals of the filter`; `eye hides amounts`; `pull to refresh refetches`; `export writes the file and opens the share sheet`; `export shows the API message on 400`.
- [ ] **Step 2: Run** `pnpm --filter mobile test statement` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter mobile test && pnpm --filter mobile build && pnpm --filter mobile lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(mobile): extrato com filtros, rolagem infinita e exportação"`

---

### Task 13: App — detalhe, lançamento à mão e revisão

**Files:**
- Create: `apps/mobile/src/statement/transaction-sheet.tsx`, `manual-transaction-sheet.tsx`, `review-sheet.tsx`, `apps/mobile/src/components/bottom-sheet.tsx` (`Modal` do RN com `animationType="slide"`, sem dependência nova), e os testes de cada folha
- Modify: `apps/mobile/src/statement/statement-screen.tsx` (item abre o detalhe; botão flutuante "Novo lançamento"; card "Para revisar (N)")

**Interfaces:**
- Consumes: `transactionActions`, as chamadas usadas na Task 10, `createManualTransaction`, `parseReaisToCents`, `listCategories`, `getTransactionSimilar`
- Mesmas ações, textos e confirmações da Task 10. Lançamento à mão com React Hook Form + Zod: data obrigatória, descrição obrigatória ("Informe a descrição."), valor válido e diferente de zero ("Informe um valor válido."), entrada/saída, categoria opcional — as mesmas regras do `ManualTransactionDialog` do web (reusar o schema se ele estiver isolado; senão mover para o core).
- [ ] **Step 1: Write the failing tests** — detalhe: um caso por tipo da Task 6; `asks about identical ones before saving`; `deletes a manual entry after confirming`; `edits necessity of a debit`; `saves as recurrence`. Lançamento: `creates and refreshes the list`; `shows field errors`; `disables the button while saving`. Revisão: os mesmos da Task 10.
- [ ] **Step 2: Run** `pnpm --filter mobile test sheet` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter mobile test && pnpm --filter mobile build && pnpm --filter mobile lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(mobile): detalhe da transação, lançamento à mão e revisão no extrato"`

---

### Task 14: Documentação e verificação final

**Files:**
- Modify: `CLAUDE.md` (Decisões de produto)

- [ ] **Step 1: Atualizar o CLAUDE.md** — trocar o item "Início no estilo meu.pluggy…" e o de tela larga pelo Início FINORA (ordem das seções; patrimônio = contas + Carteira − faturas; "Quanto posso gastar" dentro do fluxo); acrescentar: Extrato com cartão e "Líquido no filtro" (estorno no cartão é entrada); fila de revisão por regra (sugestões, transferência sem par e sem trava, sem categoria; 90 dias); olho só no Início e no Extrato, guardado no aparelho; CSV com limite de 10.000 linhas.
- [ ] **Step 2: Run** `pnpm test && pnpm lint && pnpm build && pnpm --filter @myfinances/api test:integration` — Expected: PASS
- [ ] **Step 3: Verificação manual do João** no celular (mesma rede) e no web, nos dois temas: Início, salto para o Extrato, filtros, busca, revisão, detalhe, lançamento, exportar e olho.
- [ ] **Step 4: Commit** `git commit -m "docs: Início e Extrato FINORA no CLAUDE.md"`
