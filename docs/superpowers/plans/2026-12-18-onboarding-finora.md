# Onboarding FINORA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the onboarding of web and app with the six Stitch screens (questions included), feed reserve target, diagnosis and advisor from the new answers, keep the advice style, and show the product as FINORA.

**Architecture:** The shared onboarding model in `packages/core` is replaced in place (four steps, no branching). The API gains nullable columns in `user_profiles` (additive migration) and reads only them; the old columns and the `dependents` table stay, unused. Web and app rebuild their onboarding screens on the same core helpers, plus a logged-out Welcome screen and an advice-style choice on the Consultor screen.

**Tech Stack:** pnpm + Turborepo; API Fastify + Prisma + Zod (vitest, integration on real Postgres); web Vite + React + Tailwind 4 + React Hook Form (vitest + Testing Library); app Expo SDK 58 + expo-router + NativeWind 4 (jest + RNTL 14, `render`/`fireEvent` async).

**Spec:** `docs/superpowers/specs/2026-12-18-onboarding-finora-design.md`

## Global Constraints

- Work on branch `feat/onboarding-finora`; merge to `main` after Task 12. Between Task 1 and Task 11, web and app may not typecheck (their onboarding is rewritten in Tasks 6–11): each task must leave **its own package's** tests, lint and typecheck green; the whole monorepo is green from Task 12.
- TDD: each behavior gets its failing test first. Tests that assert the old onboarding rules are rewritten, not weakened: the requirement changed (spec "Reserve target", "Questions and data"); say so in the commit body.
- Code identifiers in English; every user-facing text in pt-BR, copied from the design where it exists.
- Migration: never `pnpm db:migrate` (CLAUDE.md: it asks for a dev DB reset). Generate SQL with `prisma migrate diff` into `apps/api/prisma/migrations/20261218120000_onboarding_finora/migration.sql`, apply with `pnpm --filter @myfinances/api db:migrate:deploy`. Additive only: no column or table dropped.
- No real Gemini calls in tests (memory rule): mock it.
- Colors only from theme tokens (`text-foreground`, `bg-card`, `text-primary`…); no hard-coded hex/Tailwind palette colors. Fonts from existing tokens.
- Internal identifiers keep `myfinances` (packages, storage keys, webhook header, Expo `slug`/`scheme`).
- Mobile `Link` never takes `className` (Biome rule `no-classname-on-link`); use `asChild`.

## Review Focus

1. **A step save wiping other answers.** Saving step 2 must keep step 1, `adviceStyle` and the old columns untouched → Task 2 integration test `keeps adviceStyle and old columns when a step is saved`.
2. **Income typed at a boundary or invalid.** "3.500" is "Até R$ 3.500", "7.500" is "De R$ 3.500 a R$ 7.500", "15.000" is "De R$ 7.500 a R$ 15.000"; "abc", "0" and over R$ 1.000.000,00 show a pt-BR field error and keep the step → Task 1 `incomeRangeFor` boundary tests, Task 6/9 step test `shows an error for an invalid income`.
3. **"Não, apenas minha renda principal" mixed with activities.** Picking it clears the others, picking another clears it; `[]` means answered, `null` not answered → Task 1 `toggleActivity` tests.
4. **Dependents counter at its limits.** Minus disabled at 0, plus disabled at 20 → Task 6/9 step test `limits the dependents counter to 0..20`.
5. **Diagnosis with no bank data.** No essential spending: reserve = months × estimated income, labelled "estimativa"; with data: months × essential median, no label → Task 3 `loadReserve` tests and Task 6/9 diagnosis tests.

---

### Task 1: Core onboarding model

**Files:**
- Modify: `packages/core/src/onboarding.ts` (replace content), `packages/core/src/onboarding-form.ts` (replace content), `packages/core/src/http/profile.ts`, `packages/core/src/advisor-presentation.ts`, `packages/core/src/report-presentation.ts`, `packages/core/src/http/advisor.ts`, `packages/core/src/index.ts`
- Test: `packages/core/src/onboarding.test.ts`, `packages/core/src/onboarding-form.test.ts`, `packages/core/src/advisor-presentation.test.ts`, `packages/core/src/report-presentation.test.ts`, `packages/core/src/http/profile.test.ts`

**Interfaces:**
- Produces (in `onboarding.ts`):
  - `INCOME_RANGES = ['UP_TO_3500','FROM_3500_TO_7500','FROM_7500_TO_15000','ABOVE_15000'] as const`, `ACTIVITIES = ['FREELANCE','INVESTMENTS','RENTALS','OWN_BUSINESS'] as const`, `HOUSEHOLDS = ['ALONE','PARTNER_SHARED_BILLS','SUPPORTS_FAMILY'] as const`, `MAIN_PRIORITIES = ['GET_OUT_OF_DEBT','EMERGENCY_RESERVE','INVEST','DREAM_OR_TRIP'] as const`, `ADVICE_STYLES` (unchanged), `MAX_DEPENDENTS = 20`, `MAX_INCOME_CENTS = 100_000_000`; types `IncomeRange`, `Activity`, `Household`, `MainPriority`, `AdviceStyle`.
  - `interface OnboardingAnswers { monthlyIncomeCents: number | null; incomeRange: IncomeRange | null; activities: Activity[] | null; household: Household | null; dependentsCount: number | null; mainPriority: MainPriority | null; adviceStyle: AdviceStyle | null }` and `EMPTY_ONBOARDING_ANSWERS` (all `null`). `ProfileAnswers`, `onboardingSteps`, `clearHiddenAnswers`, `ageFrom` and the old option constants are deleted.
  - `type StepKey = 'INCOME' | 'ACTIVITIES' | 'FAMILY' | 'PRIORITY'`; `ONBOARDING_STEPS: { key: StepKey; title: string }[]` with titles `'Quanto você ganha por mês?'`, `'Você faz mais alguma atividade financeira?'`, `'Como é sua família hoje?'`, `'Qual é a sua maior prioridade agora?'`.
  - `isStepAnswered(key: StepKey, answers: OnboardingAnswers): boolean` — INCOME: `incomeRange !== null`; ACTIVITIES: `activities !== null`; FAMILY: `household !== null` (counter defaults to 0); PRIORITY: `mainPriority !== null`.
  - `incomeRangeFor(cents: number): IncomeRange` (≤ 350000 → UP_TO_3500; ≤ 750000 → FROM_3500_TO_7500; ≤ 1500000 → FROM_7500_TO_15000; else ABOVE_15000).
  - `estimatedIncomeCents(answers: OnboardingAnswers): number | null` — typed value, else midpoint: 175000, 550000, 1125000, 1500000; `null` without range.
  - `toggleActivity(current: Activity[] | null, picked: Activity | 'NONE'): Activity[]`.
  - `OPTION_LABEL` with `incomeRange` (`'Até R$ 3.500'`, `'De R$ 3.500 a R$ 7.500'`, `'De R$ 7.500 a R$ 15.000'`, `'Acima de R$ 15.000'`), `activity` (`'Freelance ou serviços extras'`, `'Investimentos e dividendos'`, `'Aluguéis ou imóveis'`, `'Negócio próprio ou vendas'`), `NO_ACTIVITY_LABEL = 'Não, apenas minha renda principal'`, `household` (`'Moro sozinho(a)'`, `'Casado(a) e divido contas'`, `'Ajudo pais ou familiares'`), `mainPriority` (`'Sair das dívidas e respirar'`, `'Montar reserva de emergência'`, `'Investir e multiplicar patrimônio'`, `'Realizar um sonho ou viagem'`), `adviceStyle` (unchanged); `PRIORITY_FOCUS_LABEL: Record<MainPriority,string>` = `'Dívidas'`, `'Reserva'`, `'Investir'`, `'Sonho'`. `ADVICE_STYLE_QUOTE` and `GEMINI_NOTICE` unchanged.
- Produces (in `onboarding-form.ts`): `parseIncomeInput(text: string): { cents: number | null; error: string | null }` — empty → `{cents:null,error:null}`; invalid/zero → error `'Informe um valor válido, como 4.500,00.'`; above `MAX_INCOME_CENTS` → `'Informe um valor até R$ 1.000.000,00.'`. Uses `parseReaisToCents` (`money.ts`). The old form schema/helpers (`profileFormSchema`, `toProfileForm`, `toProfileAnswers`, `toStepUpdate`, `stepFormFields`, `EMPTY_DEPENDENT_FORM`) are deleted.
- Produces (in `http/profile.ts`): `ReserveReason` adds `'SUPPORTS_FAMILY'`; `ProfileAnswersResponse { answers: OnboardingAnswers; completedAt; dismissedAt; reserve: { targetMonths; reasons; savedCents; essentialMedianCents; targetCents: number | null; estimated: boolean } }`; `ProfileAnswersUpdate = Partial<OnboardingAnswers> & { complete?: true; dismiss?: true }`.
- Produces: `AdvisorProfile { household: Household | null; dependentsCount: number | null; adviceStyle: AdviceStyle | null }`; `familyLabel(profile: Pick<AdvisorProfile,'household'|'dependentsCount'>): string`; `reserveReasonText(months: number, reasons: ReserveReason[]): string`.

- [ ] **Step 1: Create branch** — `git switch -c feat/onboarding-finora`.

- [ ] **Step 2: Write the failing tests** (replace the old cases in the listed test files)

```ts
it.each([[350000,'UP_TO_3500'],[350001,'FROM_3500_TO_7500'],[750000,'FROM_3500_TO_7500'],[1500000,'FROM_7500_TO_15000'],[1500001,'ABOVE_15000']])('incomeRangeFor(%i) is %s', (c, r) => expect(incomeRangeFor(c)).toBe(r))
it('estimates income from the typed value first', () => expect(estimatedIncomeCents({ ...EMPTY_ONBOARDING_ANSWERS, monthlyIncomeCents: 1035000, incomeRange: 'FROM_7500_TO_15000' })).toBe(1035000))
it('estimates income from the range midpoint', () => expect(estimatedIncomeCents({ ...EMPTY_ONBOARDING_ANSWERS, incomeRange: 'ABOVE_15000' })).toBe(1500000))
it('NONE clears the activities', () => expect(toggleActivity(['FREELANCE'], 'NONE')).toEqual([]))
it('an activity removes NONE and toggles', () => { expect(toggleActivity([], 'RENTALS')).toEqual(['RENTALS']); expect(toggleActivity(['RENTALS'], 'RENTALS')).toEqual([]) })
it('activities step is answered with an empty list', () => expect(isStepAnswered('ACTIVITIES', { ...EMPTY_ONBOARDING_ANSWERS, activities: [] })).toBe(true))
it('family step needs a household', () => expect(isStepAnswered('FAMILY', { ...EMPTY_ONBOARDING_ANSWERS, dependentsCount: 2 })).toBe(false))
it.each([['','',null],['4.500,00','',450000],['abc','Informe um valor válido, como 4.500,00.',null],['0','Informe um valor válido, como 4.500,00.',null],['1.000.000,01','Informe um valor até R$ 1.000.000,00.',null]])('parseIncomeInput(%s)', (t, e, c) => expect(parseIncomeInput(t)).toEqual({ cents: c, error: e || null }))
it('labels the family', () => { expect(familyLabel({ household: null, dependentsCount: null })).toBe('Família: não informada'); expect(familyLabel({ household: 'ALONE', dependentsCount: 0 })).toBe('Mora sozinho(a)'); expect(familyLabel({ household: 'PARTNER_SHARED_BILLS', dependentsCount: 2 })).toBe('Casado(a), 2 dependentes') })
it('explains the reserve reasons', () => expect(reserveReasonText(8, ['VARIABLE_INCOME','DEPENDENTS','SUPPORTS_FAMILY'])).toContain('8 meses'))
```

Keep the existing `reserveReasonText` cases for the old reasons, minus the dependents-count argument.

- [ ] **Step 3: Run** `pnpm --filter @myfinances/core test` — expect FAIL (functions not exported).
- [ ] **Step 4: Implement** the interfaces above. `familyLabel` household texts: `'Mora sozinho(a)'`, `'Casado(a)'`, `'Ajuda a família'`, joined with `', N dependente(s)'` when the count is above 0. `reserveReasonText` adds a phrase for `SUPPORTS_FAMILY`: `'+1 por ajudar a família'`.
- [ ] **Step 5: Run** `pnpm --filter @myfinances/core test && pnpm --filter @myfinances/core lint` — expect PASS.
- [ ] **Step 6: Commit** `feat(core): modelo do onboarding FINORA`.

### Task 2: API persistence of the new answers

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (model `UserProfile`, new enums), `apps/api/src/http/routes/profile/profile-schema.ts`, `apps/api/src/services/user-profile.ts`, `apps/api/src/http/routes/profile/get-profile-answers.ts`, `apps/api/src/http/routes/profile/update-profile-answers.ts`
- Create: `apps/api/prisma/migrations/20261218120000_onboarding_finora/migration.sql`
- Test: `apps/api/src/http/routes/profile/profile-answers.test.ts`, `apps/api/src/http/routes/profile/profile-answers.integration.test.ts`

**Interfaces:**
- Consumes: Task 1 `OnboardingAnswers`, the option constants, `MAX_DEPENDENTS`, `MAX_INCOME_CENTS`.
- Produces: Prisma enums `IncomeRange`, `Activity`, `Household`, `MainPriority`; columns `monthlyIncomeCents Int? @map("monthly_income_cents")`, `incomeRange IncomeRange? @map("income_range")`, `activities Activity[]` + `activitiesAnswered Boolean @default(false) @map("activities_answered")` (Postgres arrays can't be null-vs-empty in Prisma; the flag keeps `null` = not answered), `household Household?`, `dependentsCount Int? @map("dependents_count")`, `mainPriority MainPriority? @map("main_priority")`. `loadProfileAnswers(userId): Promise<StoredProfile>` and `saveProfile(userId, update): Promise<StoredProfile>` with `StoredProfile.answers: OnboardingAnswers`; the `dependents` table is no longer read or written.

- [ ] **Step 1: Write failing tests** — unit (mocked Prisma, per CLAUDE.md `resetPrismaMocks` + `$transaction` re-bind): `PATCH /profile/answers` rejects `dependentsCount: 21` and `monthlyIncomeCents: 0` with 400 and pt-BR messages (`'Informe de 0 a 20 dependentes.'`, `'Informe um valor entre R$ 0,01 e R$ 1.000.000,00.'`); rejects unknown enum values. Integration (real Postgres): `saves and loads the four steps` (round trip of every field, `activities: []` returns `[]`, untouched returns `null`); `keeps adviceStyle and old columns when a step is saved` (seed a profile with `adviceStyle: 'EDUCATIONAL'`, `incomeType: 'CLT'`, one `Dependent` row; save `{ household: 'ALONE', dependentsCount: 0 }`; assert `adviceStyle`, `income_type` column and the dependent row unchanged); `marks completion`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test -- profile-answers` and `test:integration` — expect FAIL.
- [ ] **Step 3: Schema + migration** — edit `schema.prisma`, then `pnpm --filter @myfinances/api exec prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --script --shadow-database-url "$SHADOW_URL" > prisma/migrations/20261218120000_onboarding_finora/migration.sql` (use the test DB URL from `.env.e2e` as shadow if needed); check the SQL is only `CREATE TYPE` + `ALTER TABLE ... ADD COLUMN`; apply with `db:migrate:deploy` on dev and test DBs; `prisma generate`.
- [ ] **Step 4: Implement** — `answersSchema` with the new fields (`dependentsCount` int 0..20; `activities` array of the enum, max 4, unique; `monthlyIncomeCents` 1..100000000 or null) plus `adviceStyle`; `saveProfile` upserts only the received keys (map `activities` to `activities` + `activitiesAnswered: true`), no `clearHiddenAnswers`, no dependents writes; `answersOf` returns `activities: row.activitiesAnswered ? row.activities : null`.
- [ ] **Step 5: Run** unit + integration tests, `pnpm --filter @myfinances/api lint`, `pnpm --filter @myfinances/api exec tsc --noEmit` — expect PASS (except files owned by Tasks 3–4: if they don't compile yet, do Tasks 3–4 before committing and commit them together).
- [ ] **Step 6: Commit** `feat(api): respostas do onboarding FINORA`.

### Task 3: Reserve target and reserve in reais

**Files:**
- Modify: `apps/api/src/lib/finance/reserve-target.ts`, `apps/api/src/services/reserve.ts`, `apps/api/src/http/routes/profile/profile-schema.ts` (response `reserve`), `apps/api/src/http/routes/profile/get-profile-answers.ts`
- Test: `apps/api/src/lib/finance/reserve-target.test.ts`, `apps/api/src/services/reserve.test.ts` (create if absent), and the reasons asserted in `reports.test.ts` / `limits.test.ts`

**Interfaces:**
- Consumes: Task 2 columns; Task 1 `estimatedIncomeCents`.
- Produces: `reserveTargetMonths(input: { activities: Activity[] | null; household: Household | null; dependentsCount: number | null }): { months: number; reasons: ReserveReason[] }`; `ReserveReason` = `'VARIABLE_INCOME' | 'DEFAULT' | 'DEPENDENTS' | 'SUPPORTS_FAMILY'` plus the legacy `'STABLE_INCOME' | 'SALARIED'` kept in the type for old reports; `Reserve` adds `targetCents: number | null` and `estimated: boolean`.

- [ ] **Step 1: Write failing tests**

```ts
it('defaults to 6', () => expect(reserveTargetMonths({ activities: null, household: null, dependentsCount: null })).toEqual({ months: 6, reasons: ['DEFAULT'] }))
it('freelance or own business means variable income', () => expect(reserveTargetMonths({ activities: ['INVESTMENTS','OWN_BUSINESS'], household: null, dependentsCount: null }).months).toBe(12))
it('adds a month per dependent and one for supporting family', () => expect(reserveTargetMonths({ activities: [], household: 'SUPPORTS_FAMILY', dependentsCount: 2 })).toEqual({ months: 9, reasons: ['DEFAULT','DEPENDENTS','SUPPORTS_FAMILY'] }))
it('caps at 12', () => expect(reserveTargetMonths({ activities: ['FREELANCE'], household: 'SUPPORTS_FAMILY', dependentsCount: 3 }).months).toBe(12))
// loadReserve
it('uses the essential median when there is spending data', ...)  // targetCents = months * median, estimated false
it('estimates from the typed income without spending data', ...) // monthlyIncomeCents 1035000, 6 months → 6210000, estimated true
it('returns no amount without spending data nor income', ...)    // targetCents null, estimated false
```

- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test -- reserve` — expect FAIL.
- [ ] **Step 3: Implement** the rule; `loadReserveTarget` selects `activities`, `activitiesAnswered`, `household`, `dependentsCount` (no more `dependent.count`); `loadReserve` computes `targetCents`/`estimated` (needs the profile's income: select it in the same query); response schema adds both fields.
- [ ] **Step 4: Run** the API unit suite — expect PASS; update report/limits tests only where they assert the old income-type reasons, explaining in the commit body.
- [ ] **Step 5: Commit** `feat(api): reserva-alvo pelas respostas novas do onboarding`.

### Task 4: Advisor context and profile

**Files:**
- Modify: `apps/api/src/lib/advisor/pack.ts`, `apps/api/src/http/routes/advisor/get-advisor.ts`, `apps/api/src/lib/gemini/advisor.ts` (only if it reads old fields)
- Test: `apps/api/src/lib/advisor/pack.test.ts`, `apps/api/src/http/routes/advisor/advisor.test.ts`

**Interfaces:**
- Consumes: Task 1 `OnboardingAnswers`, `OPTION_LABEL`; Task 2 `loadProfileAnswers`.
- Produces: `profileLines(profile: OnboardingAnswers): string[]`; `GET /advisor` `profile: { household, dependentsCount, adviceStyle }`.

- [ ] **Step 1: Write failing tests** — `profileLines` for a full profile returns exactly:
  `['- Renda: R$ 10.350,00 por mês (De R$ 7.500 a R$ 15.000)', '- Outras fontes: Freelance ou serviços extras, Investimentos e dividendos', '- Família: Casado(a) e divido contas; 1 dependente', '- Prioridade: Montar reserva de emergência', '- Estilo pedido: Direto e estratégico']`; with `activities: []` the line is `'- Outras fontes: nenhuma'`; unanswered fields produce no line. `GET /advisor` returns `profile.household`/`dependentsCount`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** API unit suite + lint + `tsc --noEmit` — PASS.
- [ ] **Step 5: Commit** `feat(api): consultor lê as respostas novas do onboarding`.

### Task 5: FINORA name and mascot assets

**Files:**
- Modify: `apps/web/index.html` (`<title>FINORA</title>`), `apps/web/public/site.webmanifest` (`name`/`short_name` `FINORA`), `apps/web/src/components/logo.tsx` (text `FINORA`), `apps/web/public/sw.js` (default title `'FINORA'`), `apps/api/src/http/server.ts` (docs title/description `FINORA`), `apps/mobile/app.json` (`"name": "FINORA"` only)
- Create: `apps/web/src/assets/fino.jpg`, `apps/mobile/assets/images/fino.jpg` (the JPEG embedded in any screen file: decode the `data:image/jpeg;base64,...` of `docs/design/stitch/screens/onboarding-step-0-welcome/OnboardingWelcome.html`)
- Test: the existing Logo/sidebar tests that assert the name (update `myFinances` → `FINORA`)

- [ ] **Step 1:** update the name assertions in web tests to `FINORA` and run `pnpm --filter web test` — FAIL.
- [ ] **Step 2:** make the edits and extract the image (`python3 -I` script reading the HTML, writing the decoded bytes).
- [ ] **Step 3:** `pnpm --filter web test && pnpm --filter web lint` — PASS; `grep -rn "myFinances" apps/web/index.html apps/web/public apps/web/src/components/logo.tsx apps/mobile/app.json` — no output.
- [ ] **Step 4: Commit** `feat: nome FINORA e mascote Fino`.

### Task 6: Web onboarding screens

**Files:**
- Modify: `apps/web/src/pages/onboarding.tsx` (rewrite), `apps/web/src/components/onboarding/diagnosis.tsx` (rewrite), `apps/web/src/components/advisor/profile-chips.tsx` (`?etapa=3`), `apps/web/src/pages/profile.tsx` (link text stays)
- Create: `apps/web/src/components/onboarding/step-shell.tsx` (header with back arrow, "N de 4", progress bar, mascot avatar, title, footer CTA), `apps/web/src/components/onboarding/option-card.tsx` (card button: icon, label, radio/checkbox indicator, `aria-pressed`), `apps/web/src/components/onboarding/income-step.tsx`, `activities-step.tsx`, `family-step.tsx` (with the counter), `priority-step.tsx`, `apps/web/src/components/onboarding/fino-avatar.tsx` (mascot in a light circle, `alt="Fino, mascote do FINORA"`)
- Delete: `apps/web/src/components/onboarding/onboarding-step.tsx`, `dependents-field.tsx`, `choice-group.tsx` (if unused after)
- Test: `apps/web/src/pages/onboarding.test.tsx` (rewrite)

**Interfaces:**
- Consumes: Task 1 helpers and labels; `PATCH profile/answers` via existing `updateProfileAnswers` in `core/http/profile.ts`; Task 3 `reserve.targetCents`/`estimated`; Task 5 `fino.jpg`.
- Produces: route `/boas-vindas?etapa=1..4` (diagnosis after step 4, no query).

- [ ] **Step 1: Write failing tests** (MSW/fetch mocks as the current test does):
  `starts at "1 de 4" with Continuar disabled`; `typing 10.350,00 selects "De R$ 7.500 a R$ 15.000"`; `shows an error for an invalid income` (`'Informe um valor válido, como 4.500,00.'`, stays on step 1); `saves only the step fields and moves on` (body of the PATCH for step 2 is `{ activities: ['FREELANCE'] }`); `"Não, apenas minha renda principal" unchecks the others`; `limits the dependents counter to 0..20` (minus disabled at 0, plus disabled at 20); `back arrow on step 1 leaves to "/"`; `opens the step from ?etapa=3`; diagnosis: `shows income, ideal reserve and focus` (`'R$ 10.350,00'`, `'R$ 62.100,00'`, `'Reserva'`), `labels an estimated reserve` (text `'estimativa'`), `completes on opening` (PATCH `{ complete: true }`), `"Conectar banco agora" goes to /conexoes?conectar=1`, `"Ir para o painel e conectar depois" goes to /`. Also `shows the Gemini notice on step 1` (`GEMINI_NOTICE`).
- [ ] **Step 2: Run** `pnpm --filter web test -- onboarding` — FAIL.
- [ ] **Step 3: Implement** the components; copy is the design's (welcome/diagnosis texts in Task 7 / below). Diagnosis copy: badge `'Perfil Concluído'` + `'100%'`; bubble `'Tudo pronto! Já calculei sua base financeira. Conecte seu banco pelo Open Finance para eu acompanhar seus gastos automaticamente.'`; rows `'Renda mensal mapeada'`, `'Reserva ideal (família)'` (append `' · estimativa'` when `estimated`), `'Foco principal'`; footnote `'Pluggy Open Finance • Padrão BACEN'`; buttons `'Conectar banco agora'`, `'Ir para o painel e conectar depois'`. Renda mapeada shows `formatBRL(monthlyIncomeCents)` or the range label. In `pages/connections.tsx`, `?conectar=1` calls the existing `connectNew()` once on mount and removes the param.
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web lint` — onboarding tests PASS.
- [ ] **Step 5: Commit** `feat(web): onboarding FINORA`.

### Task 7: Web Welcome screen

**Files:**
- Create: `apps/web/src/pages/welcome.tsx`, `apps/web/src/pages/welcome.test.tsx`
- Modify: `apps/web/src/router.tsx` (public route `/comecar`), `apps/web/src/components/protected-route.tsx` (no session → `/comecar`)

- [ ] **Step 1: Write failing tests** — renders `'FINORA'`, `'Consultor IA'`, bubble `'Oi! Eu sou o Fino. Em 4 perguntas rápidas vou conhecer sua realidade e montar seu plano!'`, heading `'Sua vida financeira no piloto automático'`, `'Orientação personalizada para sua renda, sua família e seus objetivos.'`; `'Começar agora'` → `/register`; `'Já tenho uma conta'` → `/login`; protected route without session redirects to `/comecar`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `pnpm --filter web test && pnpm --filter web lint && pnpm --filter web build` — PASS.
- [ ] **Step 5: Commit** `feat(web): tela de boas-vindas`.

### Task 8: Web advice style on Consultor

**Files:**
- Modify: `apps/web/src/components/advisor/profile-chips.tsx` (chips: `familyLabel(profile)`, style), `apps/web/src/pages/advisor.tsx`
- Create: `apps/web/src/components/advisor/advice-style-choice.tsx`
- Test: `apps/web/src/pages/advisor.test.tsx`, `apps/web/src/components/advisor-card.test.tsx` (family label)

- [ ] **Step 1: Write failing tests** — Consultor shows a radio group `'Como prefere os conselhos?'` with `OPTION_LABEL.adviceStyle` options and the saved one checked; choosing the other sends `PATCH profile/answers { adviceStyle: 'EDUCATIONAL' }`, shows `'Estilo de conselho salvo.'` and invalidates `queriesUsingProfile`; on failure shows `'Não foi possível salvar o estilo. Tente novamente.'` and restores the previous choice; disabled while saving.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `pnpm --filter web test && pnpm --filter web lint && pnpm --filter web build` — **whole web package PASS**.
- [ ] **Step 5: Commit** `feat(web): estilo de conselho no Consultor`.

### Task 9: App onboarding screens

**Files:**
- Modify: `apps/mobile/src/onboarding/onboarding-screen.tsx` (rewrite), `apps/mobile/src/onboarding/diagnosis.tsx` (rewrite), `apps/mobile/src/advisor/profile-chips.tsx` (`?step=3`), `apps/mobile/src/connections/connections-screen.tsx` (`?connect=1` opens the widget once)
- Create: `apps/mobile/src/onboarding/step-shell.tsx`, `option-card.tsx` (`accessibilityRole="radio"`/`"checkbox"` with `accessibilityState`), `income-step.tsx`, `activities-step.tsx`, `family-step.tsx`, `priority-step.tsx`, `fino-avatar.tsx`
- Delete: `apps/mobile/src/onboarding/onboarding-step.tsx`, `dependents-field.tsx`
- Test: `apps/mobile/src/onboarding/onboarding-screen.test.tsx` (rewrite)

**Interfaces:** same as Task 6 (route `/onboarding?step=1..4`; connect via `router.push('/connections?connect=1')`).

- [ ] **Step 1: Write failing tests** — the same cases as Task 6 Step 1, in RNTL (async `render`/`fireEvent`).
- [ ] **Step 2:** `pnpm --filter mobile test -- onboarding` — FAIL.
- [ ] **Step 3: Implement** with the same copy as Task 6.
- [ ] **Step 4:** run onboarding tests + `pnpm --filter mobile lint` — PASS.
- [ ] **Step 5: Commit** `feat(mobile): onboarding FINORA`.

### Task 10: App Welcome screen

**Files:**
- Create: `apps/mobile/src/auth/welcome-screen.tsx`, `apps/mobile/src/auth/welcome-screen.test.tsx`, `apps/mobile/app/(auth)/welcome.tsx` (re-export only)
- Modify: `apps/mobile/app/(auth)/_layout.tsx` (`export const unstable_settings = { initialRouteName: 'welcome' }`), `apps/mobile/src/test-utils/auth-app.tsx` (register the route)

- [ ] **Step 1: Write failing tests** — same copy as Task 7; `'Começar agora'` → `/register`, `'Já tenho uma conta'` → `/login`; signed-out app opens on Welcome.
- [ ] **Step 2:** FAIL. **Step 3:** implement (links via `<Link asChild>`). **Step 4:** auth + welcome tests and lint — PASS.
- [ ] **Step 5: Commit** `feat(mobile): tela de boas-vindas`.

### Task 11: App advice style on Consultor

**Files:**
- Modify: `apps/mobile/src/advisor/profile-chips.tsx`, `apps/mobile/src/advisor/advisor-screen.tsx`
- Create: `apps/mobile/src/advisor/advice-style-choice.tsx`
- Test: `apps/mobile/src/advisor/advisor-screen.test.tsx`, `apps/mobile/src/home/home-screen.test.tsx` (profile fixtures)

- [ ] **Step 1: Write failing tests** — same behavior and copy as Task 8.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `pnpm --filter mobile test && pnpm --filter mobile lint && pnpm --filter mobile exec tsc --noEmit` — **whole app PASS** (use `--maxWorkers=2`; the home and statement suites time out under load).
- [ ] **Step 5: Commit** `feat(mobile): estilo de conselho no Consultor`.

### Task 12: Docs, full verification, merge

**Files:**
- Modify: `CLAUDE.md` (Onboarding bullet: 4 steps from the design, no skip, "Agora não" on the Início card, welcome for logged-out, reserve rule: 6 base, 12 with freelance/own business, +1 per dependent, +1 helping family, cap 12, reserve in reais by essential median or estimated income; advice style on Consultor; product name FINORA)

- [ ] **Step 1:** update `CLAUDE.md`.
- [ ] **Step 2:** `pnpm test && pnpm lint && pnpm build` and `pnpm --filter @myfinances/api test:integration` — all PASS.
- [ ] **Step 3:** manual check on the Android emulator and the web (dark and light): welcome → register → 4 steps → diagnosis → Conexões; Consultor style change; launcher label "FINORA" (needs a native rebuild; in Expo Go only the bundle changes — note it).
- [ ] **Step 4:** apply the migration to the dev DB (`db:migrate:deploy`) if not done in Task 2.
- [ ] **Step 5: Commit** `docs: onboarding FINORA no CLAUDE.md`, then `git switch main && git merge --no-ff feat/onboarding-finora`.
