# FINORA parte 4 — Open Finance — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Conexões no visual FINORA na web e no app, com renovar autorização, revogar acesso mantendo o histórico, excluir dados e o painel "Sincronização concluída".

**Architecture:** A API ganha revogar (`DELETE /items/:id` na Pluggy + `status = 'REVOKED'`), token de atualização para renovar e as contas na listagem de conexões. O core concentra chamadas, rótulos, dias da autorização e o resumo. Web e app escrevem as telas.

**Tech Stack:** Fastify + Prisma + Zod (API), `@myfinances/core`, Vite + React + TanStack Query + Tailwind 4 (web), Expo SDK 58 + NativeWind + `react-native-pluggy-connect` (app).

**Spec:** `docs/superpowers/specs/2026-12-11-finora-open-finance-design.md`

## Global Constraints

- Textos para o usuário em português; código, testes e logs em inglês.
- Revogada: `status === 'REVOKED'`, rótulo "Acesso revogado". Sem migration.
- Revogar e excluir: Pluggy 404 = já revogado; outra falha da Pluggy → 502 e nada muda.
- Rota de sync de revogada → 409 "Esta conexão foi revogada."; `POST /sync` e webhook pulam.
- Aviso de autorização: menos de 30 dias (regra atual); vencida → "Autorização vencida".
- Abrir a tela nunca chama a IA. Pluggy mockada só no cliente (`@/lib/pluggy/client`).

## Review Focus

1. Excluir com a Pluggy fora do ar não pode apagar nada (o João acharia que cortou o acesso) — teste na Task 1.
2. Renovar conexão de outro usuário ou revogada não gera token — teste na Task 2.
3. Revogada recebendo webhook `item/updated` não sincroniza — teste na Task 1.
4. Conexão sem contas (recém-criada com falha no sync) mostra o painel de concluída sem quebrar — testes nas Tasks 4 e 5.
5. Widget fechado sem concluir não chama a API — testes nas Tasks 4 e 5.

---

### Task 1: API — revogar, excluir revoga antes e revogada não sincroniza

**Files:**
- Modify: `apps/api/src/lib/pluggy/client.ts` (+ `client.test.ts`)
- Create: `apps/api/src/http/routes/connections/revoke-connection.ts`, `apps/api/src/services/revoke-pluggy-item.ts`
- Modify: `delete-connection.ts`, `sync-connection.ts` (rota), `sync-all.ts`, `apps/api/src/services/sync-connection.ts`, `apps/api/src/http/routes/webhooks/pluggy-webhook.ts`, registro de rotas
- Test: `connections.test.ts`, `pluggy-webhook` test, `isolation.integration.test.ts`

**Interfaces:**
- Produces: `PluggyClient.deleteItem(itemId: string): Promise<void>` (lança `PluggyNotFoundError` no 404, `PluggyError` nos outros); `REVOKED_STATUS = 'REVOKED'` exportado de `revoke-pluggy-item.ts`; `revokePluggyItem(itemId: string): Promise<void>` (engole 404, traduz falha da Pluggy para `BadGatewayError` com `PLUGGY_GENERIC_ERROR_MESSAGE`).

- [ ] **Step 1: Failing tests** — client: `deleteItem sends DELETE /items/:id`, `deleteItem 404 throws PluggyNotFoundError`. Rotas: `revoke deletes the Pluggy item, marks REVOKED and keeps accounts` (204, `connection.update` com `{ status: 'REVOKED', lastError: null }`, sem `removeTransactions`); `revoke treats Pluggy 404 as revoked`; `revoke returns 502 and changes nothing when Pluggy fails`; `revoke of a revoked connection does not call Pluggy`; `revoke another user's connection is 404`; `delete revokes before deleting`; `delete returns 502 and deletes nothing when Pluggy fails`; `delete of a revoked connection does not call Pluggy`; `sync of a revoked connection is 409`; `sync-all skips revoked` (where tem `status: { not: 'REVOKED' }`); webhook `item/updated ignores a revoked connection`. Integração: revogar e excluir de outro usuário → 404 e nada muda.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test connections pluggy` — Expected: FAIL.
- [ ] **Step 3: Implement.** `syncConnection` (serviço) também lança se a conexão for revogada (defesa para outros chamadores).
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): revogar acesso da conexão mantendo o histórico`

### Task 2: API — token de renovação e contas na listagem

**Files:**
- Modify: `client.ts` (`createConnectToken`), `create-connect-token.ts`, `connection-schema.ts`, `get-connections.ts`, `create-connection.ts`
- Test: `connections.test.ts`, `client.test.ts`

**Interfaces:**
- Produces: `PluggyClient.createConnectToken(clientUserId: string, itemId?: string): Promise<string>` (com `itemId`, o corpo leva `itemId`); `POST /connections/connect-token` body opcional `{ connectionId?: uuid }`; `connectionSchema` ganha `accounts: { id, name, type: 'BANK' | 'CREDIT', balanceCents, creditLimitCents }[]` (ordem: BANK antes de CREDIT, depois nome).

- [ ] **Step 1: Failing tests** — `connect token for a connection sends its itemId`; `connect token for another user's connection is 404`; `connect token for a revoked connection is 409`; `connect token without body keeps the MeuPluggy flow`; `GET /connections returns each connection's accounts`; `POST /connections returns accounts`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test connections` — Expected: FAIL.
- [ ] **Step 3: Implement** (`connectionSelect` com `accounts: { select, orderBy }`; WALLET nunca tem `connectionId`).
- [ ] **Step 4: Run** API test + integration + lint — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): token para renovar a autorização e contas de cada conexão`

### Task 3: Core — chamadas e apresentação das conexões

**Files:**
- Modify: `packages/core/src/http/connections.ts` (+ test)
- Create: `packages/core/src/connections.ts` (+ `connections.test.ts`), export em `index.ts`

**Interfaces:**
- Produces: `Connection.accounts: ConnectionAccount[]`; `createConnectToken(connectionId?: string)`; `revokeConnection(id: string)` (`POST connections/:id/revoke`); `CONNECTION_QUERY_KEYS = ['connections','accounts','transactions','cards','dashboard']`; `connectionStatusLabel(status: string): string`; `isConnectionProblem(status: string): boolean` (LOGIN_ERROR, OUTDATED, WAITING_USER_INPUT); `isRevoked(c): boolean`; `consentInfo(expiresAt: string | null, now: Date): { text: string; tone: 'ok' | 'warning' | 'expired' } | null`; `connectionsSummary(connections): { count: number; balanceCents: number; billsCents: number }` (revogadas contam); `recentImportFilters(accountIds: string[], today: IsoDate): StatementFilters` (últimos 12 meses, pageSize 5).

- [ ] **Step 1: Failing tests** — `consentInfo` com 45 dias → `Vence em 45 dias (dd/mm/aaaa)` ok; 10 dias → warning; 1 dia → `Vence amanhã (…)`; passado → `Autorização vencida` expired; null → null. Rótulos incluindo `REVOKED` → "Acesso revogado" e desconhecido → o próprio status. Resumo soma BANK em `balanceCents` e CREDIT em `billsCents`. URLs/métodos de `revokeConnection` e `createConnectToken('id')` com `json: { connectionId }`.
- [ ] **Step 2: Run** `pnpm --filter @myfinances/core test` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** core test + typecheck + lint — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): renovar, revogar e apresentação das conexões`

### Task 4: Web — tela Conexões FINORA e "Sincronização concluída"

**Files:**
- Modify: `apps/web/src/pages/connections.tsx` (dividir em `apps/web/src/components/connections/*`), `connections.test.tsx`

- [ ] **Step 1: Failing tests** (testes atuais continuam valendo; ajustar só seletores que mudarem de texto pela spec, listando-os) — `shows accounts with balances in each connection`; `shows the summary card`; `renew opens the widget with updateItem and syncs on success`; `renew is hidden for revoked`; `revoke asks and keeps history text`; `revoke shows the API error`; `delete asks with the destructive text`; `revoked shows "Acesso revogado" and no sync button`; `after adding shows the sync-complete dialog with transaction count and latest rows`; `sync-complete with no accounts shows the empty text`; `closing the widget calls nothing`; `item id form stays under "Outra forma de conectar"`.
- [ ] **Step 2: Run** `pnpm --filter web test connections` — Expected: FAIL.
- [ ] **Step 3: Implement** no visual FINORA do Início/Extrato (cards, tokens existentes, `SortableHead` não se aplica: não há tabela).
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web build && pnpm --filter web lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): conexões no visual FINORA com renovar, revogar e sincronização concluída`

### Task 5: App — tela Conexões

**Files:**
- Modify: `apps/mobile/package.json` (`react-native-pluggy-connect`, `react-native-webview` via `expo install`)
- Create: `apps/mobile/app/connections.tsx` (reexporta), `apps/mobile/src/connections/*` (tela, card, folha de concluída, widget) + testes
- Modify: `apps/mobile/src/tabs/profile-screen.tsx` (link "Conexões"), `apps/mobile/src/home/home-header.tsx` (aviso abre a tela)

- [ ] **Step 1: Failing tests** — os da Task 4 que valem no app, mais `profile links to connections`, `home warning opens connections`, `pull to refresh refetches`.
- [ ] **Step 2: Run** `pnpm --filter mobile test connections` — Expected: FAIL.
- [ ] **Step 3: Implement**; widget mockado nos testes (fronteira externa nativa).
- [ ] **Step 4: Run** `pnpm --filter mobile test && pnpm --filter mobile lint` e o typecheck do app — Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): tela de conexões com renovar, revogar e sincronização concluída`; depois `docs: open finance no CLAUDE.md` (linha em "Decisões de produto": revogar mantém histórico, excluir revoga antes, renovar usa o mesmo item).
