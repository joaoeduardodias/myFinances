# FINORA parte 3 — Consultor em tela própria — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tela Consultor no web e no app nativo com perfil (dependentes), simulação de compra calculada por regra (sobra no mês e comprar agora × esperar), comentário opcional do Gemini, alerta de "já dá para comprar", registro da decisão (carnê cria empréstimo), sugestões de pergunta e o chat atual.

**Architecture:** O cálculo é uma função pura (`lib/advisor/purchase.ts`) sobre o pacote do consultor que já existe (`loadAdvisorPack`: "Quanto posso gastar" e meses da análise). As simulações ficam numa tabela nova e os números são recalculados a cada leitura. O alerta entra em `checkAlerts`, que já roda a cada sincronização. O `@myfinances/core` traz chamadas, tipos e o schema do formulário; web e app só desenham.

**Tech Stack:** Fastify + Prisma (Postgres), Vitest; Gemini por `lib/gemini/client` (sempre mockado nos testes); `@myfinances/core` (ky, Zod); web Vite + React 19 + TanStack Query + React Hook Form + Zod + Tailwind 4; mobile Expo SDK 58 + NativeWind 4 + jest-expo + RNTL 14.

**Spec:** `docs/superpowers/specs/2026-12-10-finora-consultor-design.md` (programa: `docs/superpowers/specs/2026-12-08-finora-programa-design.md`)

## Global Constraints

- Identificadores, nomes de teste novos, comentários técnicos e logs em inglês; textos de tela e mensagens da API para o usuário em pt-BR (arquivos de teste já em pt-BR podem receber casos em pt-BR).
- Conventional Commits em pt-BR, imperativo.
- Sem SQL cru (`config/biome/no-raw-sql.grit`). Migration com `pnpm --filter @myfinances/api db:migrate --name <nome>`.
- Nenhum número da simulação sai do Gemini; abrir a tela, criar e listar simulações nunca chama a IA. Só `POST /advisor/simulations/:id/comment` chama, e conta em `ADVISOR_DAILY_CALLS` (`takeAdvisorCall`).
- Nenhum teste chama o Gemini de verdade (memória do projeto): injeção de dependência como `askAdvisor` faz (`deps.answer`).
- "Quanto posso gastar", "A pagar", a análise e o texto atual do `packPrompt` não mudam, exceto a linha nova de família.
- Valores em centavos (`Int`); parcela = `Math.ceil(totalCents / installments)`.
- Limites: descrição 1–80 caracteres com ao menos uma letra (`descriptionKey` não vazio); `totalCents` 1–1.000.000.000; `installments` 1–600 (o `MAX_INSTALLMENTS` dos recorrentes), e `CASH` exige 1; `firstDueDate` obrigatória só em `BOOKLET` e proibida nos outros; `dependents` 0–20 ou `null`.
- Mediana da sobra: até 6 meses fechados (mês < mês de `today`), só os ≥ `historyStartMonth` quando ele existir e com `incomeCents > 0`; nenhum mês → `null`; quantidade par → média dos dois do meio, `Math.round`.
- Notificação de compra: `kind: 'PURCHASE_AFFORDABLE'`, `dedupeKey: 'purchase:<simulationId>'`, título `Já dá para comprar`, corpo `<descrição>: <R$ total> cabe no "Quanto posso gastar".`
- Toda rota de simulação filtra por `userId`; simulação de outro usuário → 404 `Simulação não encontrada.`
- Testes existentes só mudam por texto ou layout pedido aqui; listar cada um no commit que o tocou.
- Sem dependência nova.

## Review Focus

1. "Comprei" em carnê com descrição e dia iguais a um recorrente existente (unique `userId, descriptionKey, direction, dayRule, dayValue`) → 409 `Já existe um recorrente com essa descrição nesse dia.` e a simulação continua `PENDING` (tudo na mesma `$transaction`). Teste de integração na Task 3.
2. Dois cliques em "Comprei" (envio duplo) → o segundo responde 409 `A compra já foi registrada.` e não cria outro recorrente. Teste de integração na Task 3.
3. Sincronizações seguidas com o "Quanto posso gastar" acima do valor → um aviso só (alerta desligado + `dedupeKey` com `skipDuplicates`). Teste na Task 4.
4. Sem renda configurada (`noIncomeConfigured`) → o alerta não dispara, e a simulação mostra o "Quanto posso gastar" como vem hoje. Teste na Task 1 (`simulatePurchase`) e na Task 4.
5. Comentário pedido duas vezes → a segunda devolve o comentário gravado sem gastar cota. Teste na Task 5.

---

### Task 1: Cálculo da simulação (puro)

**Files:**
- Create: `apps/api/src/lib/advisor/purchase.ts`
- Modify: `apps/api/src/lib/advisor/goals.ts` (extrair `monthlySurplusCents`, usada por `savedPercent`), `apps/api/src/lib/advisor/pack.ts` (`months[]` ganha `unclassifiedCents`; `packPrompt` não muda)
- Test: `apps/api/src/lib/advisor/purchase.test.ts`, `apps/api/src/lib/advisor/goals.test.ts` (caso novo)

**Interfaces:**
- Produces:
  ```ts
  // goals.ts
  export function monthlySurplusCents(m: AnalysisMonth): number // income − (essential+avoidable+emergency+debt+unclassified)
  // purchase.ts
  export type PaymentMethod = 'CASH' | 'CARD' | 'BOOKLET'
  export type PurchaseInput = { totalCents: number; installments: number; paymentMethod: PaymentMethod }
  export type PurchaseResult = {
    installmentCents: number
    spendable: { beforeCents: number; afterCents: number; untilDate: IsoDate | null; noIncomeConfigured: boolean }
    typicalSurplus: { beforeCents: number; afterCents: number } | null
    wait: { months: number; month: string } | null // month = 'YYYY-MM'
  }
  export function medianSurplusCents(months: AdvisorPack['months'], currentMonth: string, historyStartMonth: string | null): number | null
  export function simulatePurchase(pack: Pick<AdvisorPack, 'today' | 'spendable' | 'months' | 'historyStartMonth'>, input: PurchaseInput): PurchaseResult
  ```
- `spendable.afterCents = beforeCents − installmentCents` (à vista, a parcela é o total).
- `typicalSurplus.afterCents = median − installmentCents`.
- `wait`: `null` se a mediana for `null` ou ≤ 0; `months: 0` (mês atual) se `spendable.beforeCents ≥ totalCents`; senão `Math.ceil(totalCents / median)` e o mês atual + `months`.

- [ ] **Step 1: Write the failing tests** — `monthlySurplusCents counts unclassified as spent`; `installment rounds up` (100.000 em 3x → 33.334); `cash takes the whole amount from spendable`; `median uses at most 6 closed months` (7 fechados + atual: ignora o mais antigo e o atual); `median skips months before historyStartMonth and without income`; `median of even count averages the middle two`; `no eligible month gives null surplus and null wait`; `wait is months to save the cash price` (total 320.000, mediana 100.000, em 2026-12 → `{ months: 4, month: '2027-04' }`); `wait is 0 when spendable already covers it`; `non-positive median gives null wait`; `keeps noIncomeConfigured from the pack`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test purchase goals` — Expected: FAIL (módulo inexistente).
- [ ] **Step 3: Implement** as funções acima; em `buildAdvisorPack`, copiar `unclassifiedCents` para `months[]`.
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api lint` — Expected: PASS (`pack.test.ts` muda só se comparar `months` por igualdade; listar).
- [ ] **Step 5: Commit** `feat(api): cálculo da simulação de compra do consultor`

---

### Task 2: Tabela, criar e listar simulações

**Files:**
- Modify: `apps/api/prisma/schema.prisma`, `apps/api/src/http/server.ts` (registrar as rotas novas ao lado de `askAdvisor`; vale para as Tasks 3 e 5)
- Create: migration `finora_purchase_simulations`, `apps/api/src/http/routes/advisor/simulation-schema.ts`, `create-simulation.ts`, `get-simulations.ts`, `apps/api/src/services/purchase-simulations.ts`
- Test: `apps/api/src/http/routes/advisor/simulations.test.ts`, `apps/api/src/http/routes/isolation.integration.test.ts` (casos novos)

**Interfaces:**
- Consumes: `simulatePurchase`, `PurchaseResult` (Task 1); `loadAdvisorPack`.
- Schema:
  ```prisma
  enum PurchasePaymentMethod { CASH CARD BOOKLET }
  enum PurchaseDecision { PENDING BOUGHT WAITING }
  model PurchaseSimulation {
    id, userId (cascade), description String, totalCents Int @map("total_cents"), installments Int,
    paymentMethod PurchasePaymentMethod @map("payment_method"), firstDueDate DateTime? @db.Date @map("first_due_date"),
    decision PurchaseDecision @default(PENDING), alertActive Boolean @default(false) @map("alert_active"),
    alertedAt DateTime? @map("alerted_at"), recurrenceId String? @map("recurrence_id") (Recurrence, onDelete: SetNull),
    comment String?, createdAt DateTime @default(now()) @map("created_at")
    @@index([userId, createdAt]) @@map("purchase_simulations")
  }
  // User: dependents Int?; purchaseSimulations PurchaseSimulation[]
  // NotificationKind: + PURCHASE_AFFORDABLE (usado na Task 4)
  ```
- Produces:
  ```ts
  // simulation-schema.ts
  export const simulationInput: z.ZodObject // description, totalCents, installments, paymentMethod, firstDueDate (IsoDate) com as regras das Global Constraints
  export const simulationView: z.ZodObject // id, description, totalCents, installments, paymentMethod, firstDueDate|null, decision, alertActive, alertedAt|null, comment|null, createdAt, recurrenceId|null, result: PurchaseResult
  // purchase-simulations.ts
  export async function listSimulations(userId: string, today: IsoDate): Promise<SimulationView[]> // 20 mais recentes, 1 loadAdvisorPack para todas
  export async function findOwnedSimulation(userId: string, id: string) // NotFoundError('Simulação não encontrada.')
  ```
- `POST /advisor/simulations` → 201 `{ simulation }`; `GET /advisor/simulations` → 200 `{ simulations }`. Nenhuma das duas chama o Gemini.

- [ ] **Step 1: Write the failing tests** — `creates and returns the computed result`; `does not call the advisor AI`; `rejects cash with installments`; `requires firstDueDate only for booklet`; `rejects description without letters`; `lists newest first with recomputed numbers`; isolamento: `lists only own simulations`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test simulations` — Expected: FAIL.
- [ ] **Step 3: Implement** migration, schema, serviço e rotas.
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): simulações de compra do consultor`

---

### Task 3: Decisão (comprei/vou esperar) e alerta liga/desliga

**Files:**
- Create: `apps/api/src/http/routes/advisor/decide-simulation.ts`, `toggle-simulation-alert.ts`
- Modify: `apps/api/src/services/purchase-simulations.ts`
- Test: `apps/api/src/http/routes/advisor/simulations.test.ts`, `apps/api/src/http/routes/advisor/simulations.integration.test.ts`

**Interfaces:**
- Consumes: `findOwnedSimulation` (Task 2); `descriptionKey`, `toDbDate`.
- Produces:
  ```ts
  export async function decideSimulation(userId: string, id: string, decision: 'BOUGHT' | 'WAITING', today: IsoDate, accountId?: string): Promise<SimulationView>
  ```
- `PATCH /advisor/simulations/:id/decision` body `{ decision, accountId? }` → 200 `{ simulation }`.
  - `WAITING`: `decision = WAITING`, `alertActive = true`. Vale só de `PENDING`/`WAITING`.
  - `BOUGHT`: vale de `PENDING` ou `WAITING`; já `BOUGHT` → 409 `A compra já foi registrada.`; desliga o alerta.
  - `BOUGHT` + `BOOKLET`, numa `$transaction`: cria `Recurrence` `{ kind: 'LOAN', direction: 'OUT', status: 'CONFIRMED', description, descriptionKey, expectedAmountCents: installmentCents, dayRule: 'DAY_OF_MONTH', dayValue: dia de firstDueDate, remainingInstallments: installments, remainingAsOf: today, accountId? }` e grava `recurrenceId`. `P2002` → `ConflictError('Já existe um recorrente com essa descrição nesse dia.')`. `accountId` de outro usuário → 404 `Conta não encontrada.`
  - `BOUGHT` + `CASH`/`CARD`: só registra; `accountId` é ignorado.
- `PATCH /advisor/simulations/:id/alert` body `{ active: boolean }` → 200 `{ simulation }`; ligar zera `alertedAt`; ligar em `BOUGHT` → 409 `A compra já foi registrada.`

- [ ] **Step 1: Write the failing tests** — unit: `waiting turns the alert on`; `bought cash creates no recurrence`; `bought card creates no recurrence`; `bought turns the alert off`; `alert can be toggled`; `alert on a bought simulation is a conflict`. Integração (Postgres): `bought booklet creates a confirmed loan with the installments and the due day`; `duplicate recurrence is a conflict and keeps the simulation pending` (Review Focus 1); `second bought is a conflict and creates no second recurrence` (Review Focus 2); `another user's simulation is not found`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test simulations && pnpm --filter @myfinances/api test:integration simulations` — Expected: FAIL.
- [ ] **Step 3: Implement** (religar `$transaction` no mock: `mockImplementation((cb) => cb(prismaMock))`, conforme o CLAUDE.md).
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): registra a decisão da compra e cria o empréstimo do carnê`

---

### Task 4: Aviso "Já dá para comprar"

**Files:**
- Modify: `apps/api/src/lib/finance/alerts.ts`, `apps/api/src/services/check-alerts.ts`, schemas de notificação que listam os `kind` (`apps/api/src/http/routes/notifications/*`, `packages/core/src/http/notifications.ts`)
- Test: `apps/api/src/lib/finance/alerts.test.ts`, `apps/api/src/services/check-alerts.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function decidePurchaseAlerts(
    projection: Pick<Projection, 'availableCents' | 'noIncomeConfigured'>,
    simulations: { id: string; description: string; totalCents: number }[],
  ): { notifications: NewNotification[]; firedIds: string[] }
  ```
- Dispara quando `!noIncomeConfigured && availableCents ≥ totalCents`. `checkAlerts` carrega `alertActive: true` do usuário, grava as notificações junto com as outras (mesmo `createManyAndReturn` + `sendPush`) e faz `updateMany` com `alertActive: false, alertedAt: now` nos `firedIds`.

- [ ] **Step 1: Write the failing tests** — `fires when spendable covers the cash price`; `does not fire below the price`; `does not fire without income configured` (Review Focus 4); `uses purchase:<id> as dedupe key and the copy from the constraints`; check-alerts: `turns the alert off after firing` e `second run sends nothing` (Review Focus 3).
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test alerts check-alerts` — Expected: FAIL.
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): avisa quando a compra cabe no "Quanto posso gastar"`

---

### Task 5: Comentário do Gemini, perfil e sugestões

**Files:**
- Modify: `apps/api/src/lib/gemini/advisor.ts`, `apps/api/src/lib/advisor/pack.ts` (`dependents` no pacote e no prompt), `apps/api/src/services/load-advisor-pack.ts`, `apps/api/src/http/routes/advisor/get-advisor.ts` (`profile`)
- Create: `apps/api/src/lib/advisor/suggestions.ts`, `apps/api/src/http/routes/advisor/comment-simulation.ts`, `update-advisor-profile.ts`, `get-advisor-suggestions.ts`
- Test: `apps/api/src/lib/advisor/suggestions.test.ts`, `apps/api/src/lib/advisor/pack.test.ts`, `apps/api/src/http/routes/advisor/simulations.test.ts`, `apps/api/src/http/routes/advisor/advisor.test.ts`

**Interfaces:**
- Consumes: `PurchaseResult` (Task 1), `findOwnedSimulation` (Task 2), `takeAdvisorCall`, `isEmptyPack`, `NOT_ENOUGH_DATA_TEXT`.
- Produces:
  ```ts
  // gemini/advisor.ts
  export async function commentPurchase(pack: AdvisorPack, purchase: { description: string; totalCents: number; installments: number; paymentMethod: PaymentMethod }, result: PurchaseResult, deps?: GeminiDeps): Promise<string> // até 600 caracteres
  // suggestions.ts
  export function suggestQuestions(pack: AdvisorPack): string[] // no máximo 4, sem repetidas
  // AdvisorPack
  dependents: number | null
  ```
- Prompt do comentário: `COMMON_RULES` + "Comente só os números calculados que você recebe; não refaça contas nem dê veredito de sim ou não; diga o que eles mostram e o risco, em até 3 frases."
- `POST /advisor/simulations/:id/comment` → 200 `{ comment: string | null }`: comentário já gravado volta sem chamar a IA (Review Focus 5); pacote vazio → `NOT_ENOUGH_DATA_TEXT` sem gravar; sem cota ou `GeminiUnavailableError` → `null`, com log `info` como em `askAdvisor`.
- `packPrompt`: `null` não acrescenta linha; `0` → `Família: sem dependentes.`; `1` → `Família: 1 dependente.`; `n` → `Família: n dependentes.`
- `GET /advisor` ganha `profile: { dependents: number | null }`; `PATCH /advisor/profile` `{ dependents: number | null }` (0–20) → 200 `{ profile }`.
- `GET /advisor/suggestions` → `{ suggestions: string[] }`, nesta ordem e com no máximo 4:
  1. a categoria mais acima do limite no mês: `Como reduzir <categoria> até o fim do mês?`;
  2. com próximo recebimento: `Quanto posso gastar por dia até <dd/mm>?`;
  3. a primeira categoria em alta (`indicators.risingCategories`): `Por que <categoria> está subindo?`;
  4. sempre: `Como está minha saúde financeira?`.

- [ ] **Step 1: Write the failing tests** — `comment returns the stored one without spending quota`; `comment is null when quota is over`; `comment stores the Gemini text` (com `deps` mockado); `pack prompt shows the family line` (os quatro casos); `profile update validates the range`; os quatro casos de `suggestQuestions`, mais `suggestions never exceed 4`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test advisor suggestions pack simulations` — Expected: FAIL.
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): comentário da compra, perfil com dependentes e sugestões do consultor`

---

### Task 6: Core — chamadas, tipos e formulário da simulação

**Files:**
- Modify: `packages/core/src/http/advisor.ts`, `packages/core/src/index.ts`
- Create: `packages/core/src/purchase-form.ts`
- Test: `packages/core/src/http/advisor.test.ts`, `packages/core/src/purchase-form.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // http/advisor.ts
  export type PaymentMethod = 'CASH' | 'CARD' | 'BOOKLET'
  export interface PurchaseResult { /* espelho da Task 1 */ }
  export interface PurchaseSimulation { /* espelho de simulationView */ }
  export function createSimulation(input: SimulationInput): Promise<{ simulation: PurchaseSimulation }>
  export function listSimulations(): Promise<{ simulations: PurchaseSimulation[] }>
  export function decideSimulation(id: string, decision: 'BOUGHT' | 'WAITING', accountId?: string): Promise<{ simulation: PurchaseSimulation }>
  export function setSimulationAlert(id: string, active: boolean): Promise<{ simulation: PurchaseSimulation }>
  export function commentSimulation(id: string): Promise<{ comment: string | null }> // timeout ASK_TIMEOUT_MS
  export function getAdvisorSuggestions(): Promise<{ suggestions: string[] }>
  export function updateAdvisorProfile(dependents: number | null): Promise<{ profile: { dependents: number | null } }>
  // Advisor ganha profile
  // purchase-form.ts
  export const purchaseFormSchema // description, total (texto em reais), installments (texto), paymentMethod, firstDueDate (dd/mm/aaaa)
  export type PurchaseForm = z.infer<typeof purchaseFormSchema>
  export function toSimulationInput(form: PurchaseForm): SimulationInput // usa parseReaisToCents e parseBrDate
  ```
- Mensagens dos campos: `Informe o que vai comprar.`, `Informe um valor maior que zero.`, `Informe de 1 a 600 parcelas.`, `À vista é em 1 parcela.`, `Informe a data do primeiro vencimento.`, `Data inválida.`

- [ ] **Step 1: Write the failing tests** — URLs e métodos de cada chamada; schema: cada mensagem acima; `toSimulationInput converts reais and the BR date`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/core test` — Expected: FAIL.
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/core test && pnpm --filter @myfinances/core typecheck && pnpm --filter @myfinances/core lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): simulação de compra, perfil e sugestões do consultor`

---

### Task 7: Web — tela Consultor

**Files:**
- Modify: `apps/web/src/pages/advisor.tsx`, `apps/web/src/components/advisor-card.tsx` (sai o chat; link "Abrir consultor" para `/advisor`)
- Create: `apps/web/src/components/advisor/profile-chips.tsx`, `suggestion-chips.tsx`, `purchase-simulator.tsx`, `simulation-result.tsx`, `simulation-history.tsx`
- Test: `apps/web/src/pages/advisor.test.tsx`, `apps/web/src/components/advisor-card.test.tsx` (ajustes; listar)

**Interfaces:**
- Consumes: Task 6; `AdvisorChat` e `AdvisorGoals` atuais; `formatBRL`.
- Ordem na tela: perfil → sugestões (com o chip fixo `Posso comprar…?`, que abre o simulador) → simulador → histórico → metas → chat.
- O resultado mostra:
  - **Quanto sobra no mês:** "Quanto posso gastar" antes → depois, até a data; e a sobra típica antes → depois. Com `typicalSurplus` nulo: `Sem meses suficientes para a sobra típica.`
  - **Comprar agora × esperar:** a parcela × N, e `Juntando a sobra típica, dá em N meses (mês de aaaa).`, `Já cabe no "Quanto posso gastar".` ou `Com a sobra atual não dá para juntar.`
  - Botões `Comentário do consultor`, `Salvar alerta`/`Desligar alerta`, `Comprei` e `Vou esperar`. No carnê, `Comprei` abre a confirmação `Criar o recorrente de N parcelas de R$ X?`, com conta opcional.
- Formulário com React Hook Form + `purchaseFormSchema`, erros por campo, botão desabilitado enquanto envia. Erro da API aparece com `getApiErrorMessage`.
- Tocar numa sugestão manda a pergunta ao chat (`askAdvisor`).

- [ ] **Step 1: Write the failing tests** — `shows field errors`; `submits and shows both scenarios`; `shows no-history text when typical surplus is null`; `waiting turns on the alert`; `booklet bought asks before creating the recurrence`; `shows the API conflict message`; `comment button shows the comment` e `shows unavailable when comment is null`; `profile adjust saves dependents`; `suggestion sends the question to the chat`; `home card links to the advisor page`.
- [ ] **Step 2: Run** `pnpm --filter web test advisor` — Expected: FAIL.
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web build && pnpm --filter web lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): tela do consultor com simulação de compra, perfil e sugestões`

---

### Task 8: App — aba Consultor

**Files:**
- Modify: `apps/mobile/app/(tabs)/advisor.tsx` (reexporta a tela nova), `apps/mobile/src/tabs/placeholder-screen.tsx` e `placeholder-screens.test.tsx` (sai o caso do Consultor; listar), `apps/mobile/src/home/advisor-summary-card.tsx` (se ainda levar ao espaço reservado)
- Create: `apps/mobile/src/advisor/advisor-screen.tsx`, `purchase-simulator.tsx`, `simulation-result.tsx`, `profile-chips.tsx`, `advisor-chat.tsx`
- Test: `apps/mobile/src/advisor/advisor-screen.test.tsx`

**Interfaces:**
- Consumes: Task 6; os mesmos textos da Task 7.
- Mesma ordem e comportamento da Task 7. O chat do app usa `getAdvisor`/`askAdvisor`/`clearAdvisorChat` e mostra as metas propostas com "Aceitar" (`acceptAdvisorGoal`), como na web. Pull to refresh recarrega o consultor e as simulações.

- [ ] **Step 1: Write the failing tests** — os da Task 7 que valem no app (sem o card do Início), mais `pull to refresh refetches`, `asks and shows the answer in the chat` e `accepts a proposed goal`.
- [ ] **Step 2: Run** `pnpm --filter mobile test advisor` — Expected: FAIL.
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter mobile test && pnpm --filter mobile build && pnpm --filter mobile lint` — Expected: PASS.
- [ ] **Step 5: Verificação visual pelo João:** `pnpm dev` (web, celular pelo DevTools e tela larga, nos dois temas) e o app no celular.
- [ ] **Step 6: Commit** `feat(mobile): aba consultor com simulação de compra, perfil e chat`; depois, `docs: consultor em tela própria no CLAUDE.md`, com uma linha em "Decisões de produto": simulação por regra, IA só comenta; mediana de 6 meses; carnê vira empréstimo e cartão não; aviso uma vez; perfil só com dependentes.
