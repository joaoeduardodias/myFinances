# Sobra do mês Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Início net worth card and the "Quanto posso gastar" card with one "Sobra do mês" card (web + app).

**Architecture:** A pure function in the API computes the month leftover from account balances, investments and the month status of confirmed recurrences; `GET /dashboard` returns it as `monthLeft` instead of `netWorthCents`. Web and app render the same breakdown from the shared `Dashboard` type.

**Tech Stack:** Fastify + Prisma + Vitest (API), Vite + React + Testing Library (web), Expo + NativeWind + RNTL 14 (app), `packages/core` for shared types.

**Spec:** `docs/superpowers/specs/2026-12-21-finora-sobra-do-mes-design.md`

## Global Constraints

- Identifiers, test names and comments in English; every user-visible string in pt-BR.
- Labels, exactly: card title `Sobra do mês`; group labels `Tem` and `Falta`; rows `Contas e Carteira`, `Investimentos`, `Faturas`, `Contas do mês (N)` (N = count of unpaid recurrences).
- The eye (`useHideValues().money`) hides the total and every row amount.
- "Quanto posso gastar" leaves the Início only; alarms, "Posso comprar?", Planejamento, "A pagar", recurrence detail and advisor keep using `computeProjection` untouched.
- Expected income never adds to the number.
- TDD: each test is run red before the code that makes it green.

## Review Focus

- Recurrence with no account (`accountId: null`): counts as cash bill (same rule as `affectsCash`). Test in Task 1.
- Recurrence whose first expected date this month is still ahead (DUE) vs already passed without payment (LATE): both count. Test in Task 1.
- Last day of the month with a bill due on day 1 of the next month: not counted. Test in Task 1.
- User without investments: row shows `R$ 0,00`, total unchanged. Test in Task 2.
- Eye closed: no amount from the card readable. Tests in Tasks 3 and 4.

---

### Task 1: Pure month leftover calculation

**Files:**
- Create: `apps/api/src/lib/finance/month-left.ts`
- Create: `apps/api/src/lib/finance/month-left.test.ts`
- Modify: `apps/api/src/lib/finance/projection.ts` (export the existing `affectsCash`)

**Interfaces:**
- Consumes: `monthStatus(rec, today, txs)` from `recurrence-progress.ts`; `affectsCash(rec)` from `projection.ts`; `OverviewAccount`, `ProjectionRecurrence`, `ProjectionTx`.
- Produces:
  ```ts
  export type MonthLeft = {
    totalCents: number
    cashCents: number        // BANK + WALLET balances
    investmentsCents: number
    cardBillsCents: number   // sum of CREDIT balances (positive = owed)
    billsCents: number       // unpaid recurrences this month
    billsCount: number
  }
  export function monthLeft(input: {
    today: IsoDate
    accounts: Pick<OverviewAccount, 'type' | 'balanceCents'>[]
    investmentsCents: number
    recurrences: ProjectionRecurrence[]
    transactions: ProjectionTx[]
  }): MonthLeft
  ```
  `totalCents = cashCents + investmentsCents - cardBillsCents - billsCents`. A recurrence counts in `bills*` when `direction === 'OUT'`, `affectsCash(rec)` and `monthStatus(...)?.state` is `'DUE'` or `'LATE'`; amount is `expectedAmountCents`.

- [ ] **Step 1: Write the failing tests** in `month-left.test.ts` (build recurrences like `projection.test.ts` does; today `2026-10-25` unless stated):
  - `sums cash and investments and subtracts card bills`: BANK 500000, WALLET 10000, CREDIT 90000, investments 250000, no recurrences → `{ totalCents: 670000, cashCents: 510000, investmentsCents: 250000, cardBillsCents: 90000, billsCents: 0, billsCount: 0 }`.
  - `subtracts a bill due later this month`: OUT 150000 on day 30, bank account → `billsCents: 150000, billsCount: 1`.
  - `subtracts a late bill not paid this month`: OUT 40000 on day 10, no transaction → counted.
  - `ignores a bill already paid this month`: same, with a linked transaction (`recurrenceId`) on 2026-10-10 → `billsCount: 0`.
  - `counts a bill without account`: `accountId: null, accountType: null` → counted.
  - `ignores card, payroll, external, paid off and incoming recurrences`: one each (`accountType: 'CREDIT'`; `payrollDeduction: true`; `kind: 'EXTERNAL'`; `paidOff: true`; `direction: 'IN'`) → `billsCount: 0`.
  - `ignores next month's bill on the last day of the month`: today `2026-10-31`, OUT due day 1 → `billsCount: 0`.

- [ ] **Step 2: Run to see them fail**
  Run: `pnpm --filter @myfinances/api exec vitest run src/lib/finance/month-left.test.ts`
  Expected: FAIL, module `./month-left` not found.

- [ ] **Step 3: Export `affectsCash` from `projection.ts` and implement `monthLeft` in `month-left.ts`.**

- [ ] **Step 4: Run the tests again plus `projection.test.ts` and `recurrence-progress.test.ts`.** Expected: PASS.

- [ ] **Step 5: Commit** `feat(api): cálculo da sobra do mês`

### Task 2: Dashboard returns `monthLeft`

**Files:**
- Modify: `apps/api/src/services/reserve.ts` (add `loadInvestmentsCents`)
- Modify: `apps/api/src/http/routes/dashboard/get-dashboard.ts`
- Modify: `apps/api/src/http/routes/dashboard/dashboard.test.ts`
- Modify: `packages/core/src/http/dashboard.ts`

**Interfaces:**
- Consumes: `monthLeft`, `MonthLeft` (Task 1).
- Produces:
  - `export async function loadInvestmentsCents(userId: string): Promise<number>` in `reserve.ts` (sum of `investment.balanceCents` for the user; `loadSavedCents` reuses it).
  - Response field `monthLeft: { totalCents, cashCents, investmentsCents, cardBillsCents, billsCents, billsCount }` (all `z.number().int()`); `netWorthCents` is removed from the zod schema, the route and the core `Dashboard` type.
  - `packages/core/src/http/dashboard.ts`: `export interface MonthLeft` with the same six fields, and `Dashboard.monthLeft: MonthLeft`.

- [ ] **Step 1: Replace the test `net worth is accounts plus wallet minus card bills`** (the approved spec retires that number) with `month left adds investments and subtracts unpaid bills`: same accounts as the old test (500000 checking, 10000 wallet, 90000 card), `prismaMock.investment.findMany` → `[{ balanceCents: 250000 }]`, default recurrences (rent 150000 on day 30, unpaid) → `monthLeft` equals `{ totalCents: 520000, cashCents: 510000, investmentsCents: 250000, cardBillsCents: 90000, billsCents: 150000, billsCount: 1 }`, and `body.netWorthCents` is `undefined`. Add `month left without investments`: `investment.findMany` → `[]` → `investmentsCents: 0`. Assert the investment query is filtered by `userId: userA`. Set `investment.findMany` → `[]` in `beforeEach`.

- [ ] **Step 2: Run to see them fail**
  Run: `pnpm --filter @myfinances/api exec vitest run src/http/routes/dashboard`
  Expected: FAIL, `monthLeft` undefined.

- [ ] **Step 3: Implement**: load investments in parallel with `loadFinanceSnapshot`, call `monthLeft`, update the schema and the core type.

- [ ] **Step 4: Run** the dashboard tests, `pnpm --filter @myfinances/api test` and `pnpm --filter @myfinances/api exec tsc --noEmit` (or the package's typecheck script). Expected: PASS. Web and app typecheck will fail on `netWorthCents` until Tasks 3–4.

- [ ] **Step 5: Commit** `feat(api): painel devolve a sobra do mês no lugar do patrimônio`

### Task 3: Web card

**Files:**
- Create: `apps/web/src/components/home/month-left-card.tsx` (replaces `net-worth-card.tsx`, deleted)
- Delete: `apps/web/src/components/home/spend-card.tsx` (only the Início used it)
- Modify: `apps/web/src/pages/home.tsx`, `apps/web/src/pages/home.test.tsx`

**Interfaces:**
- Consumes: `Dashboard.monthLeft` (Task 2).
- Produces: `export function MonthLeftCard({ data }: { data: Dashboard })`, a `Card` with `role="region"` labelled by its `Sobra do mês` heading; it drops the old "este mês" badge and the card limit share (both already shown by the flow summary and "Contas conectadas"). In `home.tsx` it takes `NetWorthCard`'s slot (`order-1`), and the `SpendCard` slot (`order-5`) is removed.

- [ ] **Step 1: Update `home.test.tsx`.** In `base`, replace `netWorthCents` with `monthLeft: { totalCents: 320000, cashCents: 410000, investmentsCents: 250000, cardBillsCents: 189000, billsCents: 151000, billsCount: 4 }`. Replace the tests tied to the retired cards (`shows the net worth and the month result`, `signs a negative month result with a minus`, the limit-share assertion inside the cards-without-limit test, `shows what can be spent and the per-day line`, `shows elapsed days and how much can be spent per day`) with:
  - `shows the month leftover with its breakdown`: region `Sobra do mês` contains `R$ 3.200,00`, `Tem`, `Contas e Carteira` / `R$ 4.100,00`, `Investimentos` / `R$ 2.500,00`, `Falta`, `Faturas` / `R$ 1.890,00`, `Contas do mês (4)` / `R$ 1.510,00`.
  - `no longer shows how much can be spent`: no region named `Quanto posso gastar`.
  - In the existing `eye hides every money value on the page` test, the `Sobra do mês` region shows none of the amounts above.
  - Swap the other `findByRole('region', { name: 'Seu patrimônio' })` waits for `Sobra do mês`.

- [ ] **Step 2: Run to see them fail**
  Run: `pnpm --filter web exec vitest run src/pages/home.test.tsx`
  Expected: FAIL, no region `Sobra do mês`.

- [ ] **Step 3: Implement `MonthLeftCard`, wire it in `home.tsx`, delete `net-worth-card.tsx` and `spend-card.tsx`.**

- [ ] **Step 4: Run** `pnpm --filter web test`, `pnpm --filter web build` and `pnpm lint`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(web): sobra do mês no Início no lugar do patrimônio e do gastar`

### Task 4: App card

**Files:**
- Create: `apps/mobile/src/home/month-left-card.tsx` (replaces `net-worth-card.tsx`, deleted)
- Delete: `apps/mobile/src/home/spend-card.tsx`
- Modify: `apps/mobile/src/home/home-screen.tsx`, `apps/mobile/src/home/home-screen.test.tsx`

**Interfaces:**
- Consumes: `Dashboard.monthLeft` from `@myfinances/core/http/dashboard`.
- Produces: `export function MonthLeftCard({ data }: { data: Dashboard })` using `SectionCard testID="month-left-card"` and `SectionTitle`, the same labels as the web.

- [ ] **Step 1: Update `home-screen.test.tsx`** the same way as Task 3 (same `monthLeft` fixture). The `net-worth-card` assertions become `month-left-card` assertions of the same texts as the web test, the `spend-card` test becomes `expect(screen.queryByTestId('spend-card')).toBeNull()`, and the eye test checks the card hides the amounts.

- [ ] **Step 2: Run to see them fail**
  Run: `pnpm --filter mobile test -- src/home/home-screen.test.tsx`
  Expected: FAIL, no `month-left-card`.

- [ ] **Step 3: Implement, wire in `home-screen.tsx`, delete the two old cards.**

- [ ] **Step 4: Run** `pnpm --filter mobile test`, the mobile typecheck script and `pnpm lint`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(mobile): sobra do mês no Início no lugar do patrimônio e do gastar`

### Task 5: Product decisions and full check

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Update the decisions.** In "Início FINORA", replace `patrimônio = contas + Carteira − faturas; "Quanto posso gastar" fica dentro do fluxo;` with `"Sobra do mês" = contas + Carteira + investimentos − faturas − recorrentes de saída não pagos no mês (sem cartão, folha, quitado e fora da Pluggy; entrada prevista não soma); "Quanto posso gastar" saiu do Início e segue no alarme, "Posso comprar?" e Planejamento (decisão do João);`. In "Patrimônio e dívidas", delete `O patrimônio do Início não soma investimentos (falta decisão do João).`

- [ ] **Step 2: Run** `pnpm test`, `pnpm lint` and `pnpm build` at the root. Expected: all PASS; record any failure that predates the branch separately.

- [ ] **Step 3: Commit** `docs: sobra do mês no CLAUDE.md`
