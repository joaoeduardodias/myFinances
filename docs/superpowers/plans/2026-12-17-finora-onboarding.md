# FINORA parte 8a — Onboarding: plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** onboarding em 5 etapas com perguntas que mudam conforme as respostas, na web e no app. As respostas alimentam o consultor (contexto e estilo) e a reserva-alvo da nota e do Planejamento.

**Architecture:** o fluxo das perguntas é uma função pura em `@myfinances/core/onboarding`, que a API também importa para anular respostas escondidas. As tabelas novas são `UserProfile` (1:1) e `Dependent` (N:1), que substituem `User.dependents`. A regra pura da reserva-alvo fica em `apps/api/src/lib/finance/reserve-target.ts`, e um serviço `loadReserve` é usado pelo relatório, pelo planejamento e pelo perfil. As rotas são `GET/PATCH /profile`. As telas novas são `/boas-vindas` na web e `onboarding` no app.

**Tech Stack:** Fastify + Zod + Prisma, Vitest, React + TanStack Query + React Hook Form, Expo + RNTL, Biome.

**Spec:** `docs/superpowers/specs/2026-12-17-finora-onboarding-design.md` (números entre parênteses são os itens dela).

## Global Constraints

- Dinheiro em centavos inteiros; mês `YYYY-MM`; "hoje" é `todayIso()` na API e `todayInSaoPaulo()` no core.
- Textos ao usuário em pt-BR; identificadores, testes e logs em inglês. Textos usados pela web e pelo app ficam no `core`.
- Nenhum teste chama o Gemini de verdade: `generateJson`/cliente sempre mockado (memória "sem chamadas reais à IA").
- Migration: **não** rodar `pnpm db:migrate` (pede reset). Gerar o SQL com `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` dentro de `apps/api/prisma/migrations/20261217120000_user_profile/migration.sql`, acrescentar a cópia de dados (Task 2), aplicar com `pnpm --filter @myfinances/api db:migrate:deploy` e também no banco de teste (`.env.e2e`).
- Limites: dependentes 0–20; objetivo até 280 caracteres; preocupação até 500; "para quem" até 80; nome do dependente até 60; custo e valor da ajuda de 1 a 100.000.000 centavos; ano de nascimento de 1900 até o ano corrente.
- Aviso fixo nos textos livres (objetivo, preocupação, para quem): "Esta resposta vai para o Gemini (Google) quando o consultor responder. No plano grátis, o Google pode usá-la para melhorar os produtos dele."
- RNTL 14: `render`/`fireEvent` async; `app/` só reexporta telas de `src/`.

## Review Focus

- Trocar uma resposta que esconde outras (Casado → Solteiro; ajuda sim → não; Autônomo → CLT): as escondidas viram `null` no servidor, mesmo que o cliente as mande (Task 3, teste "clears hidden answers on PATCH").
- Usuário antigo com `dependents = 2` e sem perfil: abre o onboarding com 2 dependentes sem nome, a reserva-alvo já soma 2 e o chip do consultor mostra "2 dependentes" (Tasks 2, 3).
- Salvar a etapa 2 duas vezes não duplica dependentes: a lista é substituída numa transação (Task 3).
- `?nome=` e `?prazo=` inválidos na criação de meta (prazo `2026-13`, nome com 500 caracteres): o formulário abre com o prazo vazio e o nome cortado no limite do schema da meta, sem quebrar (Tasks 6, 8).
- Perfil todo nulo: `packPrompt` igual ao de hoje, sem a linha "Família" e sem o bloco "Perfil:", e a reserva-alvo é 6 (Tasks 2, 4).

---

### Task 1: Core — fluxo, opções e textos do onboarding

**Files:** Create `packages/core/src/onboarding.ts` (+`onboarding.test.ts`); Modify `packages/core/package.json` (export `"./onboarding": "./src/onboarding.ts"`), `packages/core/src/index.ts`.

**Interfaces (produz):**
- `INCOME_TYPES = ['CLT','PUBLIC_SERVANT','SELF_EMPLOYED','BUSINESS_OWNER','RETIRED','OTHER'] as const`; `MARITAL_STATUSES = ['SINGLE','PARTNERED','DATING']`; `BILL_SPLITS = ['EQUAL','PROPORTIONAL','MOSTLY_ME','MOSTLY_PARTNER','SEPARATE']`; `DEPENDENT_KINDS = ['CHILD','PARENT','OTHER']`; `SUPPORT_PAYMENTS = ['BANK','CASH']`; `ADVICE_STYLES = ['DIRECT','EDUCATIONAL']`, e os tipos `IncomeType`, `MaritalStatus`, … derivados.
- `interface DependentAnswer { name: string | null; kind: DependentKind; birthYear: number | null; monthlyCostCents: number | null }`
- `interface ProfileAnswers { incomeType; incomeVaries: boolean | null; maritalStatus; billSplit; dependents: DependentAnswer[]; supportsSomeone: boolean | null; supportWho: string | null; supportMonthlyCents: number | null; supportPayment; mainGoal: string | null; mainGoalDeadline: string | null; adviceStyle; worry: string | null }` (enums `| null`).
- `type QuestionKey = keyof ProfileAnswers`; `type StepKey = 'INCOME' | 'FAMILY' | 'SUPPORT' | 'DREAMS' | 'GUIDANCE'`.
- `onboardingSteps(answers: ProfileAnswers): { key: StepKey; title: string; prompt: string; questions: QuestionKey[] }[]`: sempre 5 etapas, na ordem da spec (5–9).
- `clearHiddenAnswers(answers: ProfileAnswers): ProfileAnswers`: anula toda pergunta que `onboardingSteps` não mostra.
- `EMPTY_PROFILE_ANSWERS: ProfileAnswers` (tudo nulo, `dependents: []`).
- `OPTION_LABEL`: rótulos pt-BR de cada valor (copiar da spec: "CLT", "Servidor público", "Autônomo ou freelancer", "Empresário", "Aposentado ou pensionista", "Outro"; "Solteiro(a)", "Casado(a) ou união estável", "Namorando"; "Meio a meio", "Proporcional à renda", "Eu pago a maior parte", "A outra pessoa paga a maior parte", "Cada um paga o seu"; "Filho(a)", "Pai ou mãe", "Outro"; "Pelo banco", "Em dinheiro"; "Direto e estratégico", "Educativo e cauteloso").
- `GEMINI_NOTICE` (texto fixo do aviso).
- `ageFrom(birthYear: number, today: IsoDate): number` (ano de hoje − ano).

- [ ] Testes falhando em `onboarding.test.ts`:
  - `incomeVaries` só aparece em INCOME para `SELF_EMPLOYED`, `BUSINESS_OWNER` e `OTHER`.
  - `billSplit` só aparece para `PARTNERED`.
  - `supportWho`, `supportMonthlyCents` e `supportPayment` só aparecem com `supportsSomeone === true`.
  - Com respostas vazias, as etapas são `['INCOME','FAMILY','SUPPORT','DREAMS','GUIDANCE']` e INCOME tem só `incomeType`.
  - `clearHiddenAnswers({ ...married, maritalStatus: 'SINGLE', billSplit: 'EQUAL' }).billSplit === null`; para `incomeType: 'CLT', incomeVaries: true`, o `incomeVaries` vira `null`; com `supportsSomeone: false`, os três campos de ajuda viram `null`.
  - `ageFrom(2022, '2026-12-17') === 4`.
- [ ] Implementar. `pnpm --filter @myfinances/core test` e `pnpm --filter @myfinances/core exec tsc --noEmit` passam.
- [ ] Commit `feat(core): fluxo das perguntas do onboarding`.

### Task 2: API — tabelas, reserva-alvo e nota com o alvo pessoal

**Files:** Modify `apps/api/prisma/schema.prisma`, `apps/api/package.json` (dep `"@myfinances/core": "workspace:*"`); Create migration `20261217120000_user_profile`, `apps/api/src/lib/finance/reserve-target.ts` (+teste), `apps/api/src/services/reserve.ts`; Modify `apps/api/src/lib/finance/health-report.ts` (+teste), `apps/api/src/services/month-report.ts`, `apps/api/src/http/routes/reports/get-month-report.ts` (+`reports.test.ts`).

**Interfaces:**
- Consome: os enums e `ProfileAnswers` da Task 1 (`@myfinances/core/onboarding`).
- Produz:
  - Prisma: `UserProfile` (`userId` PK/FK com cascade, um campo por item de `ProfileAnswers` menos `dependents`, `completedAt`, `dismissedAt`, `updatedAt`; enums Prisma com os mesmos valores) e `Dependent` (`id`, `userId`, `name?`, `kind`, `birthYear?`, `monthlyCostCents?`, `position`; índice `[userId, position]`). Remove `User.dependents`.
  - `reserveTargetMonths(input: { incomeType: IncomeType | null; incomeVaries: boolean | null; dependents: number }): { months: number; reasons: ReserveReason[] }`, com `type ReserveReason = 'STABLE_INCOME' | 'SALARIED' | 'VARIABLE_INCOME' | 'DEFAULT' | 'DEPENDENTS'`.
  - `loadReserve(userId: string, today: IsoDate): Promise<{ savedCents: number; essentialMedianCents: number; targetMonths: number; reasons: ReserveReason[] }>` em `services/reserve.ts`. Ele move `loadReserveCents` e a mediana do essencial (`RESERVE_MONTHS`, `closedMonths`) que hoje estão em `month-report.ts`.
  - `HealthScoreInput.reserveTargetMonths: number`; `MonthReport.reserveTargetMonths: number`.

- [ ] Testes falhando em `reserve-target.test.ts` (it.each):
  - Servidor ou aposentado → 3 (`STABLE_INCOME`); CLT → 6 (`SALARIED`); autônomo ou empresário → 12 (`VARIABLE_INCOME`); outro → 6 (`DEFAULT`); nulo → 6 (`DEFAULT`).
  - `OTHER` + `incomeVaries: true` → 12; `CLT` + `incomeVaries: true` → 6, porque a pergunta não vale para CLT e o valor é ignorado.
  - CLT + 2 dependentes → 8, com `['SALARIED','DEPENDENTS']`; autônomo + 3 → 12 (teto); servidor + 20 → 12.
- [ ] Testes falhando em `health-report.test.ts`:
  - Alvo 3 e reserva = 3× o essencial → `RESERVE.points === 25`.
  - Alvo 12 e 6× → `12.5`.
  - Os cenários atuais passam `reserveTargetMonths: 6` e continuam iguais.
- [ ] Teste falhando em `reports.test.ts`: a resposta traz `reserveTargetMonths`. Com perfil `SELF_EMPLOYED` e 1 dependente no `prismaMock`, o valor é `12`; sem perfil, é `6`.
- [ ] Editar o schema, gerar a migration (Global Constraints) e acrescentar ao SQL, antes do `DROP COLUMN "dependents"`:
  ```sql
  INSERT INTO "dependents" ("id", "user_id", "kind", "position")
  SELECT gen_random_uuid(), u."id", 'OTHER', g.n - 1
  FROM "users" u, generate_series(1, COALESCE(u."dependents", 0)) AS g(n);
  ```
  Aplicar no dev e no teste. Conferir no psql que um usuário com `dependents = 2` ganhou 2 linhas.
- [ ] Implementar `reserveTargetMonths`, `loadReserve` e o `reservePart` com `linearPoints(ratio, 0, reserveTargetMonths)`. `buildMonthReport` passa a usar `loadReserve`.
- [ ] `pnpm --filter @myfinances/api test`, `pnpm --filter @myfinances/api test:integration`, lint e `tsc` passam. Os testes que liam `dependents` do `User` quebram aqui e são corrigidos na Task 3. Se preferir um commit verde, faça a troca mínima do `select` em `get-advisor.ts`/`load-advisor-pack.ts` para `_count: { select: { dependents: true } }` já nesta task.
- [ ] Commit `feat(api): perfil do usuário e reserva-alvo pessoal`.

### Task 3: API — `GET/PATCH /profile`, consultor e planejamento lendo o perfil

**Files:** Create `apps/api/src/http/routes/profile/{get-profile.ts,update-profile.ts,profile-schema.ts,profile.test.ts,profile.integration.test.ts}`, `apps/api/src/services/user-profile.ts`; Modify `server.ts`, `routes/advisor/get-advisor.ts` (+`advisor.test.ts`), `routes/limits/get-category-limits.ts` (+`limits.test.ts`); Delete `routes/advisor/update-advisor-profile.ts` e os testes dele.

**Interfaces:**
- Consome: `clearHiddenAnswers`, `ProfileAnswers` (Task 1); `loadReserve`, `ReserveReason` (Task 2).
- Produz:
  - `loadProfileAnswers(userId): Promise<{ answers: ProfileAnswers; completedAt: string | null; dismissedAt: string | null }>`. Sem linha em `UserProfile`, devolve `EMPTY_PROFILE_ANSWERS` com os dependentes da tabela.
  - `GET /profile` → `{ answers, completedAt, dismissedAt, reserve: { targetMonths, reasons, savedCents, essentialMedianCents } }`.
  - `PATCH /profile` com corpo `Partial<ProfileAnswers> & { complete?: true; dismiss?: true }` → mesmo formato do GET. O servidor junta o corpo com o salvo, aplica `clearHiddenAnswers` e grava num `$transaction` (upsert do perfil; com `dependents` no corpo, `deleteMany` + `createMany` com `position` = índice).
  - `GET /advisor` → `profile: { dependents: number | null; adviceStyle: AdviceStyle | null }`. `dependents` é a contagem da tabela, ou `null` quando não há dependente nem perfil.
  - `GET /category-limits` ganha `reserve: { savedCents, targetMonths, targetCents: number | null, missingCents: number | null }`. `targetCents = targetMonths × essentialMedianCents`; é `null` quando a mediana é 0. `missingCents = max(0, target − saved)`.
- [ ] Testes falhando (`profile.test.ts`, `prismaMock`; ligar `$transaction.mockImplementation((cb) => cb(prismaMock))`):
  - GET sem perfil → respostas vazias e `reserve.targetMonths === 6`.
  - PATCH `{ incomeType: 'CLT' }` faz upsert só com esse campo.
  - "clears hidden answers on PATCH": salvo `PARTNERED` + `EQUAL`, PATCH `{ maritalStatus: 'SINGLE', billSplit: 'EQUAL' }` grava `billSplit: null`.
  - PATCH com `dependents` de 2 itens chama `deleteMany` e depois `createMany` com `position` 0 e 1.
  - `complete: true` grava `completedAt`; `dismiss: true` grava `dismissedAt`.
  - 400 em pt-BR para: 21 dependentes ("Informe de 0 a 20 dependentes."), objetivo com 281 caracteres, `mainGoalDeadline: '2026-13'`, `birthYear: 1899` e custo 0.
- [ ] Testes falhando em `profile.integration.test.ts` (Postgres): o usuário B não lê nem altera o perfil do A; sem token → 401; PATCH grava e o GET seguinte devolve o gravado.
- [ ] Atualizar `advisor.test.ts` (contagem pela tabela e `adviceStyle`) e `limits.test.ts` (`reserve` com mediana 0 → `targetCents: null`). Remover os testes de `PATCH /advisor/profile`, que sai por decisão da spec (23).
- [ ] Implementar e registrar as rotas no `server.ts`.
- [ ] API: testes, `test:integration`, lint e `tsc` passam.
- [ ] Commit `feat(api): rotas do perfil e perfil no consultor e no planejamento`.

### Task 4: API — perfil e estilo no prompt do consultor

**Files:** Modify `apps/api/src/lib/advisor/pack.ts` (+`pack.test.ts`), `apps/api/src/services/load-advisor-pack.ts`, `apps/api/src/lib/gemini/advisor.ts` (+`advisor.test.ts`); fixtures `dependents: null` em `suggestions.test.ts` e `simulations.test.ts`.

**Interfaces:**
- Consome: `loadProfileAnswers` (Task 3), `ProfileAnswers`, `OPTION_LABEL` e `ageFrom` (Task 1).
- Produz: `AdvisorPack.profile: ProfileAnswers | null` (troca `dependents`); `profileLines(profile: ProfileAnswers, today: IsoDate): string[]`; `styleInstruction(style: AdviceStyle | null): string`.

- [ ] Testes falhando em `pack.test.ts`:
  - Perfil `null` ou todo vazio → nenhuma linha começa com "Perfil" nem com "Família".
  - Perfil completo → o bloco contém `Renda: Autônomo ou freelancer, varia muito`, `Estado civil: Casado(a) ou união estável; contas: Proporcional à renda`, `Dependente: Mateus, Filho(a), 4 anos, R$ 1.850,00/mês`, `Ajuda fora de casa: "mãe", R$ 600,00/mês, em dinheiro`, `Objetivo: "Quitar o carro" até 12/2027` e `Preocupação: "dívida do cartão"`.
  - Dependente sem nome nem idade → `Dependente: Outro`.
- [ ] Testes falhando em `advisor.test.ts` (Gemini mockado): com `adviceStyle: 'DIRECT'`, o `system` do resumo, da resposta e do comentário termina com a frase do estilo direto; `EDUCATIONAL` usa a outra; `null` deixa o `system` igual ao de hoje. As frases (copiar):
  - DIRECT: `Estilo pedido pela pessoa: direto e estratégico. Frases curtas; comece pelos riscos e pelo caminho mais rápido.`
  - EDUCATIONAL: `Estilo pedido pela pessoa: educativo e cauteloso. Explique as opções sem termos de mercado e sem pressa.`
- [ ] Implementar. O comentário do topo do `packPrompt` ("nenhum texto do usuário") passa a dizer que os textos do perfil entram entre aspas por decisão do João.
- [ ] API: testes, lint e `tsc` passam.
- [ ] Commit `feat(api): consultor com o perfil e o estilo escolhido`.

### Task 5: Core — cliente e tipos do perfil, reserva no relatório e no planejamento

**Files:** Create `packages/core/src/http/profile.ts` (+teste); Modify `packages/core/src/http/{advisor,reports,limits}.ts`, `packages/core/src/{advisor-presentation,report-presentation,onboarding}.ts` (+testes).

**Interfaces:**
- Produz:
  - `getProfile(): Promise<UserProfile>`, `updateProfile(body: ProfileUpdate): Promise<UserProfile>` e `profileQueryKey = ['profile'] as const`, com os tipos espelhando a Task 3.
  - Sai `updateAdvisorProfile`; `AdvisorProfile` vira `{ dependents: number | null; adviceStyle: AdviceStyle | null }`.
  - `MonthReport.reserveTargetMonths: number`; `CategoryLimitsResponse.reserve` (Task 3).
  - `reserveTargetText(months: number): string` → `"N meses do essencial guardados"` (1 → "1 mês do essencial guardado"). O `SCORE_PART_TEXT.RESERVE.target` passa a vir dela.
  - `reserveReasonText(months: number, reasons: ReserveReason[], dependents: number): string`, por exemplo `"12 meses: renda variável e 2 dependentes"`, `"6 meses: salário CLT"`, `"3 meses: renda estável"`, `"6 meses: padrão"`.
  - `adviceStyleLabel(style)` para o chip do consultor.
- [ ] Testes falhando com esses textos exatos, mais `updateProfile` enviando PATCH em `profile` com o corpo (padrão de `goals.test.ts`).
- [ ] Implementar. Core: testes e `tsc`. Web e app: `tsc` acusa quem usava `updateAdvisorProfile`; esses usos são resolvidos nas Tasks 7 e 9.
- [ ] Commit `feat(core): cliente do perfil e textos da reserva-alvo`.

### Task 6: Web — tela do onboarding

**Files:** Create `apps/web/src/pages/onboarding.tsx` (+`onboarding.test.tsx`) e `apps/web/src/components/onboarding/{onboarding-step.tsx,dependents-field.tsx,diagnosis.tsx}`; Modify `router.tsx` (rota `/boas-vindas`, protegida), `pages/register.tsx` (+teste: `navigate('/boas-vindas')`), `pages/goal-new.tsx` e `components/goals/goal-form.tsx` (prop `prefill?: { name: string; deadline: string }` lida de `?nome=&prazo=`).

**Interfaces:** Consome a Task 1 (`onboardingSteps`, `OPTION_LABEL`, `GEMINI_NOTICE`, `EMPTY_PROFILE_ANSWERS`) e a Task 5 (`getProfile`, `updateProfile`, `reserveReasonText`).

- Uma etapa por vez, com a barra "Etapa X de 5" e o balão do consultor (`prompt` da etapa). `?etapa=2` abre direto na etapa 2.
- React Hook Form + Zod por etapa. Os erros do servidor aparecem por campo ou no topo.
- "Continuar" grava a etapa com `updateProfile` (só os campos dela) e avança. "Pular por enquanto" avança sem gravar. Os botões ficam desabilitados enquanto grava.
- Na etapa 5, "Continuar" grava com `complete: true` e mostra o diagnóstico (13): `reserveReasonText`, o guardado contra o alvo, o custo somado dos dependentes informados, "O consultor passa a considerar suas respostas" e o botão "Ir para o Início". "Pular por enquanto" na etapa 5 também manda `complete: true`.
- "Criar meta com seu objetivo" (no diagnóstico, só com o objetivo preenchido) abre `/metas/nova?nome=<objetivo>&prazo=<YYYY-MM>`. A meta não guarda link com o perfil.

- [ ] Testes falhando em `onboarding.test.tsx` (MSW ou mock do cliente, como `planning.test.tsx`):
  - CLT esconde "Sua renda muda muito…" e Autônomo mostra.
  - Casado mostra "Como vocês dividem as contas da casa?".
  - O contador de dependentes adiciona as linhas de dependente.
  - "Continuar" chama `updateProfile` só com os campos da etapa.
  - "Pular por enquanto" não chama `updateProfile` e avança.
  - Ao voltar com perfil salvo, os campos já vêm preenchidos.
  - Etapa 5 → diagnóstico com "8 meses: salário CLT e 2 dependentes".
  - O aviso do Gemini aparece perto do objetivo.
  - no diagnóstico, "Criar meta com seu objetivo" leva a `/metas/nova?nome=Quitar%20o%20carro&prazo=2027-12`.
  - `goal-new` com `?prazo=2026-13` abre o prazo vazio.
- [ ] Teste falhando em `register.test.tsx`: depois do cadastro, a rota é `/boas-vindas`.
- [ ] Implementar. `pnpm --filter web test`, `pnpm lint` e `pnpm --filter web build` passam.
- [ ] Commit `feat(web): onboarding`.

### Task 7: Web — entradas, consultor, planejamento e relatório

**Files:** Create `apps/web/src/components/home/onboarding-card.tsx`; Modify `pages/home.tsx` (+teste), `pages/profile.tsx` (+`profile.test.tsx`), `components/advisor/profile-chips.tsx` (+`advisor.test.tsx`), `pages/planning.tsx` (+teste), `components/report/health-score-card.tsx` (+`report.test.tsx`).

- Início: cartão "Conte sobre você (2 min)" com "Começar" (→ `/boas-vindas`) e "Agora não" (`updateProfile({ dismiss: true })`, invalida `profileQueryKey`). Aparece só com `completedAt` e `dismissedAt` nulos (17).
- Perfil: "Suas respostas" leva a `/boas-vindas` (18).
- Consultor: os chips mostram `familyLabel` e o `adviceStyleLabel` quando há estilo. "Ajustar" leva a `/boas-vindas?etapa=2`, e o diálogo de dependentes sai (19).
- Planejamento: cartão "Reserva de emergência" com guardado, alvo, "Faltam R$ X" ou "Reserva completa" e, com `targetCents` nulo, "Sem gasto essencial nos últimos 6 meses" (12).
- Relatório: o alvo da parte Reserva usa `reserveTargetText(report.reserveTargetMonths)`.

- [ ] Testes falhando para cada item acima. No Início: o cartão some depois de "Agora não" e não aparece com `completedAt`. No Planejamento: alvo 8 meses × mediana R$ 2.000 e guardado R$ 10.000 → "Faltam R$ 6.000,00". No Relatório: "12 meses do essencial guardados".
- [ ] Implementar. Testes, lint e build do web passam.
- [ ] Commit `feat(web): entradas do onboarding e reserva-alvo no planejamento`.

### Task 8: App — tela do onboarding

**Files:** Create `apps/mobile/src/onboarding/{onboarding-screen.tsx,onboarding-screen.test.tsx,onboarding-step.tsx,dependents-field.tsx,diagnosis.tsx}` e `apps/mobile/app/onboarding.tsx` (reexporta); Modify `src/auth/session-stack.tsx` (`<Stack.Screen name="onboarding" />` no bloco protegido), `src/test-utils/auth-app.tsx` (rota), `src/auth/register-screen.tsx` (+teste: depois do `signIn`, `router.replace('/onboarding')`), `src/goals/goal-new-screen.tsx` + `goal-form.tsx` (`prefill` por `useLocalSearchParams` `name`/`deadline`).

- Mesmo comportamento da Task 6. Escolhas em botões com `accessibilityRole="radio"`, contador com "−"/"+", `KeyboardAvoidingView` nos campos de texto. `etapa` é parâmetro de rota (`/onboarding?step=2`).
- "Criar meta com seu objetivo" (diagnóstico) → `router.push({ pathname: '/goal-new', params: { name, deadline } })`.

- [ ] Testes falhando, os mesmos cenários da Task 6 em RNTL, mais o cadastro levando a `/onboarding` (`toHavePathname`).
- [ ] Implementar. `pnpm --filter mobile test` e `tsc` do app passam.
- [ ] Commit `feat(mobile): onboarding`.

### Task 9: App — entradas, consultor, planejamento e relatório

**Files:** Create `apps/mobile/src/home/onboarding-card.tsx`; Modify `src/home/home-screen.tsx` (+teste), `src/tabs/profile-screen.tsx` (+teste: botão "Suas respostas" → `/onboarding`), `src/advisor/profile-chips.tsx` (+`advisor-screen.test.tsx`), `src/planning/planning-screen.tsx` (+teste), `src/report/health-score-card.tsx` (+`report-screen.test.tsx`).

- Mesmo conteúdo da Task 7, nas telas do app. "Ajustar" leva a `/onboarding?step=2`.

- [ ] Testes falhando com os mesmos valores da Task 7.
- [ ] Implementar. Testes e `tsc` do app passam.
- [ ] Commit `feat(mobile): entradas do onboarding e reserva-alvo no planejamento`.

### Task 10: Docs

**Files:** `CLAUDE.md`.

- [ ] Em "Decisões de produto":
  - Trocar "Perfil do consultor só com dependentes" por uma linha sobre o onboarding: web `/boas-vindas`, app pelo Perfil e pelo cartão do Início; 5 etapas puláveis; respostas, inclusive os textos livres, vão ao Gemini (decisão do João); reserva-alvo 3/6/12 meses pela renda, +1 por dependente, teto 12, sem resposta 6; ajuda em dinheiro não vira recorrente.
- [ ] `pnpm test`, `pnpm lint` e `pnpm build` na raiz passam.
- [ ] Commit `docs: onboarding no CLAUDE.md`.
