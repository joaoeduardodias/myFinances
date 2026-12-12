# FINORA parte 6 — Metas e Sonhos: plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** metas com valor-alvo e prazo, ligadas a fontes da Pluggy ou alimentadas por aportes à mão, com simulador, cenários, lembrete de aporte e aviso de conclusão, na web e no app.

**Architecture:** tabelas `savings_goals`, `goal_sources`, `goal_contributions` e `goal_snapshots`; serviço `services/goals.ts` calcula o guardado e conclui; rotas REST em `http/routes/goals/`; a sincronização regrava os retratos e conclui; `check-alerts` emite os dois avisos; projeção, cenários e sobra livre como funções puras no `@myfinances/core`; telas web e app.

**Tech Stack:** Prisma, Fastify + Zod, Vitest, React + TanStack Query + React Hook Form + Zod, Expo + RNTL.

**Spec:** `docs/superpowers/specs/2026-12-12-finora-metas-e-sonhos-design.md` (números entre parênteses abaixo são os itens dela).

## Global Constraints

- Migration gerada com `prisma migrate diff` e aplicada com `db:migrate:deploy` no dev e no banco de teste (nunca `db:migrate`).
- Dinheiro em centavos inteiros; taxa como fração ao ano (0.1065 = 10,65%); mês como `YYYY-MM`.
- Textos ao usuário em pt-BR; identificadores, testes e logs em inglês. Textos compartilhados por web e app ficam no `core` (como `holdings-presentation.ts`).
- Toda rota checa o dono (meta, fonte, aporte de outro usuário → 404).
- Sem chamadas reais à Pluggy nem ao Gemini em testes.
- RNTL 14: `render` e `fireEvent` são async; `app/` só reexporta telas de `src/`.

## Review Focus

- Escolher como fonte um investimento ou conta que já é fonte de outra meta, ou de outro usuário: 409 / 404, nada gravado (Task 2).
- Resgate maior que o guardado, aporte com data futura ou valor ≤ 0: 400 com mensagem por campo (Task 2).
- Alvo já alcançado na criação (ex.: "já tenho" ≥ alvo): a meta nasce `COMPLETED` e o aviso sai uma vez só (Tasks 2 e 4).
- Aporte que não cobre o alvo em 600 meses, ou prazo no mês atual/passado: projeção diz "não chega nesse ritmo"/aporte necessário = falta inteira, sem laço infinito nem divisão por zero (Task 3).
- Investimento some da Pluggy numa meta ligada: a meta não zera em silêncio, não conclui e não entra no lembrete (Tasks 2 e 4).

---

### Task 1: API — tabelas e cálculo do guardado

**Files:** `prisma/schema.prisma`, migration nova, `src/services/goals.ts` (+`goals.test.ts`).

**Schema:**
- `enum GoalCategory { TRAVEL RESERVE ASSETS INVESTMENTS OTHER }`, `enum GoalMode { MANUAL LINKED }`, `enum GoalStatus { ACTIVE PAUSED COMPLETED ARCHIVED }`, `enum GoalContributionKind { DEPOSIT WITHDRAWAL }`.
- `SavingsGoal` (`savings_goals`): `id, userId, name, category, targetCents, deadlineMonth String?, monthlyCents Int @default(0), annualRate Float?, mode, status @default(ACTIVE), completedAt DateTime?, createdAt, updatedAt`; `@@index([userId])`.
- `GoalSource` (`goal_sources`): `id, goalId (cascade), investmentId String? @unique (cascade), accountId String? @unique (cascade)`; exatamente um dos dois (checado no serviço).
- `GoalContribution` (`goal_contributions`): `id, goalId (cascade), kind, amountCents (>0), date @db.Date, note String?, createdAt`.
- `GoalSnapshot` (`goal_snapshots`): `goalId (cascade), month, savedCents`; `@@id([goalId, month])`.
- `NotificationKind` ganha `GOAL_REMINDER` e `GOAL_COMPLETED`.

**Interfaces (produz):**
- `type GoalView = { id, name, category, targetCents, deadlineMonth, monthlyCents, annualRate, mode, status, completedAt, savedCents, investedCents: number | null, sourcesMissing: boolean, sources: { kind: 'INVESTMENT' | 'ACCOUNT', id, name, balanceCents }[] }`.
- `loadGoals(userId): Promise<GoalView[]>` — guardado (10), aplicado só quando todas as fontes são investimentos com `investedCents` (11), `sourcesMissing` = ligada sem fonte (22).
- `completeReachedGoals(userId): Promise<{ id: string, name: string }[]>` — `ACTIVE` com `savedCents >= targetCents` e sem `sourcesMissing` vira `COMPLETED` com `completedAt`; devolve as que mudaram agora (20).
- `writeGoalSnapshots(userId, month): Promise<void>` — upsert do guardado das ligadas com fonte (9).
- `notifyGoalsCompleted(userId, goals: { id, name }[]): Promise<void>` cria `GOAL_COMPLETED`, `dedupeKey` `goal-completed:<id>`, título "Você chegou lá: <nome>", corpo "A meta <nome> alcançou o valor-alvo."; `skipDuplicates` + `sendPush` como em `check-alerts` (24).

- [ ] Testes de `notifyGoalsCompleted` (cria um aviso por meta; repetir não duplica) e de `loadGoals` (à mão soma aportes − resgates; ligada soma saldos e ignora aportes guardados; aplicado nulo com uma conta entre as fontes; ligada sem fonte → `sourcesMissing`, guardado 0), `completeReachedGoals` (conclui só ACTIVE; PAUSED e `sourcesMissing` não; já concluída não volta na lista) e `writeGoalSnapshots` (regrava o mês, ignora à mão) falhando.
- [ ] Schema + migration (`prisma migrate diff` → `db:migrate:deploy` no dev e no teste); implementar.
- [ ] `pnpm --filter @myfinances/api test`, lint e `tsc` passam.
- [ ] Commit `feat(api): tabelas de metas e cálculo do guardado`.

### Task 2: API — rotas das metas

**Files:** `src/http/routes/goals/{goal-schema,list-goals,get-goal,create-goal,update-goal,delete-goal,create-contribution,delete-contribution,list-goal-sources}.ts`, `goals.test.ts`, `goals.integration.test.ts`, `server.ts`, `http/routes/isolation.integration.test.ts`.

**Interfaces:**
- Consome `loadGoals`, `completeReachedGoals` e `notifyGoalsCompleted` (Task 1).
- `GET /goals` → `{ goals: GoalView[] }`.
- `GET /goals/:id` → `{ goal: GoalView, contributions: { id, kind, amountCents, date, note }[], snapshots: { month, savedCents }[] }` (contribuições por data desc).
- `POST /goals` body `{ name (1..60), category, targetCents (>0), deadlineMonth?, monthlyCents (>=0), annualRate? (0..1), mode, initialCents? (só MANUAL, >0), sources?: { investmentId? | accountId? }[] (só LINKED, ≥1) }` → 201 `{ id }`. `initialCents` vira `DEPOSIT` de hoje (18).
- `PATCH /goals/:id` body parcial do mesmo schema + `status` (`ACTIVE|PAUSED|ARCHIVED`; `COMPLETED` não é aceito). Trocar `sources` substitui todas; trocar `mode` mantém aportes (19).
- `DELETE /goals/:id` → 204 (cascata).
- `POST /goals/:id/contributions` body `{ kind, amountCents (>0), date (<= hoje), note? }` → 201; 409 `GOAL_NOT_MANUAL` em meta ligada; 400 `WITHDRAWAL_EXCEEDS_SAVED` se o resgate passa do guardado.
- `DELETE /goals/:id/contributions/:contributionId` → 204.
- `GET /goal-sources` → `{ investments: { id, name, issuer, balanceCents, investedCents, rateLabel, dueDate, goalId|null }[], accounts: { id, name, institution, balanceCents, goalId|null }[] }` — só `ACTIVE` e `BANK` (7).
- Fonte já usada por outra meta → 409 `GOAL_SOURCE_TAKEN` ("Essa fonte já está em outra meta."); fonte de outro usuário → 404.
- Toda escrita que muda guardado chama `completeReachedGoals` (POST/PATCH da meta e POST/DELETE de aporte).

- [ ] Testes de rota (401; CRUD; validações por campo com mensagens em pt-BR; `initialCents` vira aporte; `initialCents >= targetCents` nasce concluída; 409 fonte tomada; 409 aporte em ligada; 400 resgate maior; 400 data futura; PATCH não aceita `COMPLETED`) e isolamento (B não lista, lê, edita, apaga nem usa fonte do A) falhando.
- [ ] Implementar; testes, lint e `tsc`.
- [ ] Commit `feat(api): rotas de metas, fontes e aportes`.

### Task 3: Core — projeção, cenários e sobra livre

**Files:** `packages/core/src/goals.ts` (+test), `packages/core/src/goals-presentation.ts` (+test), `packages/core/src/http/goals.ts` (+test), `index.ts`; `apps/api/src/http/routes/goals/list-goals.ts` (acrescenta `freeSurplusCents`).

**Interfaces (produz):**
- `monthsToTarget({ savedCents, targetCents, monthlyCents, annualRate }): number | null` — 0 se já alcançou; null se passa de 600 meses ou aporte 0 sem juros (12). Usa `annualToMonthlyRate` de `holdings.ts`.
- `requiredMonthly({ savedCents, targetCents, annualRate, months }): number` — `months <= 0` → falta inteira (12).
- `projectedBalance({ savedCents, monthlyCents, annualRate, months }): number` e `projectedInterest(...)`: juros = saldo projetado − guardado − aportes.
- `goalPace(goal, currentMonth): 'ON_TRACK' | 'BEHIND' | 'NO_DEADLINE'` (13).
- `goalScenarios(goal, currentMonth, freeSurplusCents | null): { key: 'A'|'B'|'C', monthlyCents, arrivalMonth|null, monthsLeft|null, interestCents }[]` — B só com prazo e quando difere de A; C só com sobra livre > 0 (16).
- `freeSurplus(medianSurplusCents | null, goals): number | null` — mediana − soma de `monthlyCents` das `ACTIVE` (14).
- `pickOptimization(goals, currentMonth, freeSurplusCents): { goalId, extraCents } | null` — BEHIND de prazo mais próximo; extra = min(falta para o prazo, sobra livre) (17).
- `goalTerm(goal, currentMonth): 'SHORT'|'MEDIUM'|'LONG'|null` (até 12 meses, 13–36, >36; sem prazo null) (26).
- `homeGoals(goals, n = 3)` — ativas por prazo asc, sem prazo por último (30).
- Presentation: rótulos e ícones de categoria, situação, ritmo, origem ("À mão" / nomes das fontes), texto de viabilidade "Esse aporte usa X% da sua sobra livre" (15), aviso de fonte sumida (22).
- HTTP: `listGoals()` → `{ goals, freeSurplusCents }`, `getGoal(id)`, `createGoal`, `updateGoal`, `deleteGoal`, `createContribution`, `deleteContribution`, `listGoalSources()`; schema Zod do formulário `goalFormSchema` compartilhado por web e app.
- A API: `GET /goals` passa a devolver `freeSurplusCents` (via `loadAdvisorPack` + `medianSurplusCents` + `freeSurplus`; null sem renda/histórico).

- [ ] Testes falhando: alvo já alcançado → 0; sem juros = ceil(falta/aporte); com 1% a.m. chega antes; 600 meses → null; `requiredMonthly` com prazo no mês atual → falta inteira; ritmo nos três casos; cenários sem prazo (só A e C), sem sobra (só A e B); sobra livre ignora PAUSED; otimização escolhe o prazo mais próximo e limita à sobra; faixas 12/13/36/37 meses; `homeGoals` ordena; viabilidade arredonda %.
- [ ] Implementar; `pnpm --filter @myfinances/core test`, lint, `tsc`; teste da rota com `freeSurplusCents`.
- [ ] Commit `feat(core): projeção, cenários e sobra livre das metas`.

### Task 4: API — sincronização e avisos

**Files:** `src/services/sync-connection.ts` (`mergeRenewedAccounts` e fim de `runSync`), `src/lib/finance/alerts.ts` (`decideGoalReminder`), `src/services/check-alerts.ts`, testes de cada um.

**Interfaces:**
- `mergeRenewedAccounts` passa `GoalSource.accountId` da conta antiga para a nova (22).
- Depois de `syncHoldingsSafely`: `writeGoalSnapshots(userId, currentMonth)` e `notifyGoalsCompleted(userId, await completeReachedGoals(userId))`, isolados (falha vai ao log, não derruba a sincronização).
- `decideGoalReminder({ today, salaryCreditThisMonth: boolean, goals: { name, monthlyCents }[], existingKeys }): NewNotification | null` — `goal-reminder:YYYY-MM`, título "Hora de guardar", corpo "Viagem R$ 950,00, Reserva R$ 500,00" (23). Metas: `MANUAL`, `ACTIVE`, `monthlyCents > 0`.
- Em `checkAlerts`: o salário vem de `pickPayrollSource` sobre os recebimentos do snapshot; `salaryCreditThisMonth` = existe transação do mês com `recurrenceId` dele.

- [ ] Testes falhando: renovação move a fonte; sincronização grava retrato e conclui ligada; falha no retrato não derruba a sync; conclusão notifica uma vez só (segunda sync não repete); lembrete sai com salário no mês, não sai sem salário, sem meta à mão com aporte, nem duas vezes no mês; PAUSED e ligada fora do lembrete.
- [ ] Implementar; testes da API (unit + `test:integration`), lint e `tsc`.
- [ ] Commit `feat(api): metas na sincronização, lembrete de aporte e aviso de conclusão`.

### Task 5: Web — lista, criação e detalhe

**Files:** `apps/web/src/pages/goals.tsx` (reescrita) + `goals.test.tsx`, `pages/goal-new.tsx` + test, `pages/goal-detail.tsx` + test, `components/goals/{goal-card,goal-form,goal-simulator,goal-scenarios,goal-contribution-dialog,goal-history-chart,goal-source-picker}.tsx`, `router.tsx`.

- Lista (26): cabeçalho com totais e ritmo, card de sugestão com "Aplicar" (PATCH `monthlyCents`), filtros, cards, "Nova meta". Sem metas do consultor.
- Criar (27, 18): React Hook Form + `goalFormSchema`; simulador com "Fixar aporte" / "Fixar data" e chegada ao vivo; viabilidade; seletor de fontes mostrando saldo, aplicado, taxa e vencimento, fontes tomadas desabilitadas com o nome da meta; "Quanto você já tem?" só à mão.
- Detalhe (28): cabeçalho, aportes próprios × rendimentos quando há aplicado, curva Histórico/Projeção, cenários com "Usar este", histórico (tabela com `SortableHead` na à mão), "Ajustar meta" (mesmo formulário, confirmação ao trocar modo), pausar/retomar/arquivar/excluir com confirmação, aviso de fonte sumida.
- Aporte extra (29): diálogo; à mão grava aporte/resgate com antes/depois; ligada só simula e explica.

- [ ] Testes falhando: lista vazia e com metas, filtros (Curto/Médio/Longo/Concluídas/Arquivadas, sem prazo só em Todas), sugestão aplica; criação à mão e ligada (body enviado), erro 409 de fonte exibido, viabilidade; detalhe com cenários e "Usar este", aporte grava e invalida a consulta, resgate maior mostra erro, ligada só simula, excluir pede confirmação, fonte sumida; erro de carga.
- [ ] Implementar; `pnpm --filter web test`, lint e build.
- [ ] Commit `feat(web): metas e sonhos`.

### Task 6: Web — card do Início

**Files:** `apps/web/src/components/home/goals-card.tsx`, `pages/home.tsx`, `pages/home.test.tsx`.

- [ ] Testes falhando: mostra 3 metas por `homeGoals`, % e barra, link para `/metas`; some sem metas; olho esconde os valores.
- [ ] Implementar; testes, lint, build; commit `feat(web): metas em andamento no Início`.

### Task 7: App — metas e card do Início

**Files:** `apps/mobile/src/goals/{goals-screen,goal-new-screen,goal-detail-screen,goal-card,goal-form,goal-scenarios,contribution-sheet,goal-source-picker}.tsx` + testes, `src/home/goals-card.tsx` + `home-screen.tsx`/test, `app/(tabs)/goals.tsx` passa a reexportar `GoalsScreen` real, `app/goal-new.tsx`, `app/goal/[id].tsx`, `Stack.Screen` em `app/_layout.tsx`; remover `GoalsScreen` de `tabs/placeholder-screen.tsx` e ajustar `placeholder-screens.test.tsx` (o placeholder deixa de existir — explicar no commit).

- [ ] Os mesmos casos de teste das Tasks 5 e 6 no app (folha em vez de diálogo).
- [ ] Implementar; `pnpm --filter mobile test`, `tsc` e lint.
- [ ] Commit `feat(mobile): metas e sonhos`.

### Task 8: Docs

- [ ] Linha de decisão no CLAUDE.md (metas ligadas ou à mão, fonte única, lembrete e conclusão, sem mover dinheiro); commit `docs: metas e sonhos no CLAUDE.md`.
