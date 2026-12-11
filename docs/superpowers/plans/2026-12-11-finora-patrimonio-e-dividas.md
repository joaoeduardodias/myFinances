# FINORA parte 5 — Patrimônio e dívidas: plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** investimentos e empréstimos da Pluggy guardados a cada sincronização, central de dívidas (com os empréstimos lançados à mão) e simulador de quitação, na web e no app.

**Architecture:** tabelas `investments` e `loans` preenchidas por `syncHoldings` dentro da sincronização (falha isolada); rotas `GET /investments` e `GET /debts`; resumo e simulador como funções puras no `@myfinances/core`; telas web e app.

**Tech Stack:** Prisma, Fastify + Zod, Vitest, React + TanStack Query, Expo + RNTL.

**Spec:** `docs/superpowers/specs/2026-12-11-finora-patrimonio-e-dividas-design.md`

## Global Constraints

- Migration gerada com `prisma migrate diff` e aplicada com `db:migrate:deploy` (nunca `db:migrate`).
- Dinheiro em centavos inteiros; taxas como fração (0.0525 = 5,25%).
- Textos ao usuário em pt-BR; identificadores e testes em inglês.
- Sem chamadas reais à Pluggy nem ao Gemini em testes.

## Review Focus

- Pluggy devolve campo nulo ou tipo inesperado num contrato: o contrato é ignorado com log, os outros entram.
- Endpoint de investimentos falha: a sincronização das transações termina e os investimentos antigos ficam.
- Lista vazia da Pluggy: nada é apagado.
- Parcela menor que os juros do mês no simulador: aviso, sem laço infinito.
- Usuário B não vê investimentos nem dívidas do A (isolation test).

---

### Task 1: API — tabelas, cliente da Pluggy e sincronização

**Files:** `prisma/schema.prisma`, migration nova, `src/lib/pluggy/{types,client}.ts`, `src/lib/finance/loan-terms.ts` (+test), `src/services/sync-holdings.ts` (+test), `src/services/sync-connection.ts`, fakes de cliente nos testes.

**Interfaces:**
- `PluggyClient.listInvestments(itemId): Promise<unknown[]>`, `listLoans(itemId): Promise<unknown[]>` (paginado, GET `/investments` e `/loans`).
- `parsePluggyInvestment(raw): InvestmentFields | null`, `parsePluggyLoan(raw): LoanFields | null` (Zod; inválido → null).
- `monthlyPaymentCents(loan): number | null` e `installmentProgress(loan)` em `loan-terms.ts` (regras 5 e 6 da spec).
- `syncHoldings(client, itemId, connectionId, userId): Promise<void>`.

- [ ] Testes de `loan-terms` (parcela informada, PRICE calculada, sem parcela; progresso só em meses) e de `syncHoldings` (upsert, apaga sumidos, lista vazia não apaga, ignora cheque especial e status não ACTIVE, contrato inválido ignorado) falhando.
- [ ] Implementar; `runSync` chama `syncHoldingsSafely` depois das contas.
- [ ] Migration + `db:migrate:deploy` no dev e no banco de teste; testes, lint e tsc da API.
- [ ] Commit `feat(api): investimentos e empréstimos da Pluggy na sincronização`.

### Task 2: API — rotas

**Files:** `src/http/routes/holdings/{list-investments,list-debts}.ts` (+tests), `server.ts`, isolation test.

**Interfaces:**
- `GET /investments` → `{ investments: { id, name, issuer, type, subtype, balanceCents, investedCents, rateLabel, dueDate, institution }[] }`.
- `GET /debts` → `{ debts: { id, source: 'PLUGGY'|'MANUAL', name, institution, balanceCents|null, balanceEstimated, annualRate|null, monthlyPaymentCents|null, paidInstallments|null, totalInstallments|null, remainingInstallments|null, endsOn (YYYY-MM)|null }[] }`.

- [ ] Testes de rota (401, lista do usuário, lançado à mão com saldo estimado, quitado fora) e isolamento falhando; implementar; commit `feat(api): rotas de investimentos e dívidas`.

### Task 3: Core

**Files:** `packages/core/src/http/holdings.ts`, `packages/core/src/holdings.ts` (+tests), `index.ts`.

**Interfaces:** `listInvestments()`, `listDebts()`; `investmentsTotal(list)`; `debtsSummary(list) → { totalCents, monthlyCents, annualRate|null, monthlyRate|null }`; `annualToMonthlyRate(a)`; `simulatePayoff({ balanceCents, monthlyRate, paymentCents, extraCents }) → { months, interestCents } | null` (null quando a parcela não cobre os juros ou passa de 600 meses); `presentValueCents(paymentCents, monthlyRate, n)`; `addMonths(yyyyMm, n)`.

- [ ] Testes falhando, implementar, commit `feat(core): resumo das dívidas e simulador de quitação`.

### Task 4: Web — `/patrimonio`

- [ ] Testes da página (investimentos e total, resumo, contrato da Pluggy e lançado à mão, simulador com e sem taxa, aviso de parcela pequena, vazio e erro), rota e item na barra lateral; implementar; build e lint; commit `feat(web): patrimônio e central de dívidas`.

### Task 5: App — tela pelo Perfil

- [ ] Os mesmos testes no app, rota `app/holdings.tsx`, `Stack.Screen`, link no Perfil; testes, tsc e lint; commit `feat(mobile): patrimônio e central de dívidas`.

### Task 6: Docs

- [ ] Linha de decisão no CLAUDE.md; commit `docs: patrimônio e dívidas no CLAUDE.md`.
