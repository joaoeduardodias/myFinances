# Central de avisos (web + app) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A notification center on the web (`/avisos`) and in the app (`notifications` route from an Início bell), with filters, severity, featured critical, day sections and one action per notification.

**Architecture:** All rules (group, severity, action, destination, filter counts, featured pick, day sections, time label) live in one pure module in `packages/core`, tested with a fixed `now`. Web and app only render it and map the destination key to their own routes. API and database do not change.

**Tech Stack:** packages/core (Vitest), web (Vite + React + TanStack Query + Testing Library), mobile (Expo Router + NativeWind + Jest + RNTL 14, async `render`/`fireEvent`).

**Spec:** `docs/superpowers/specs/2026-12-21-finora-central-de-avisos-design.md`

## Global Constraints

- No API, Prisma or schema change. Data comes from `GET /notifications` (30 most recent, `unreadCount`) and `POST /notifications/read` (marks all) through `@myfinances/core/http/notifications`.
- Query key `['notifications']` on both platforms; refetch every 60 s.
- Nothing marks read automatically: only the "Marcar lidas" buttons (center and web bell dropdown).
- User-facing text in pt-BR, code identifiers/tests names in English (test names may follow the file's existing language).
- Labels never say "IA". Nothing moves money.
- Timezone for day grouping: America/Sao_Paulo (`todayInSaoPaulo`, `daysBetween` in `packages/core/src/period.ts`).
- Mobile: screens and tests in `apps/mobile/src/`, `app/notifications.tsx` only re-exports; register the route in `src/auth/session-stack.tsx` and `src/test-utils/auth-app.tsx`; `Link` needs `asChild` (Biome rule).
- Lint: `pnpm lint` (Biome). Never run `pnpm format` on `apps/api`.
- Commits: Conventional Commits in Portuguese, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Notification created at 23:30 in São Paulo (02:30 UTC next day) must land in "Hoje" for a São Paulo `now` on that day, not "Ontem" — test in Task 1.
- Featured critical item must not appear twice (featured card and its day section) and must not show under "Metas" — test in Task 1.
- "Marcar lidas" pressed twice quickly must send one request (button disabled while pending) — tests in Tasks 2 and 4.
- API error on the center must show an error with "Tentar novamente", not an empty state that looks like "no notifications" — tests in Tasks 2 and 4.
- Bell badge on the app with the notifications request failing must not break the Início (no badge, rest renders) — test in Task 5.

---

### Task 1: Core presentation rules

**Files:**
- Create: `packages/core/src/notifications-presentation.ts`
- Test: `packages/core/src/notifications-presentation.test.ts`
- Modify: `packages/core/src/index.ts` (export everything below)

**Interfaces:**
- Consumes: `AppNotification`, `NotificationKind` from `./http/notifications`; `todayInSaoPaulo`, `daysBetween` from `./period`; `formatDateTimeToDate` from `./format`.
- Produces:
  - `type NotificationGroup = 'alerts' | 'goals'`
  - `type NotificationSeverity = 'critical' | 'attention'`
  - `type NotificationDestination = 'home' | 'planning' | 'advisor' | 'goals'`
  - `type NotificationFilter = 'all' | 'alerts' | 'goals'`
  - `notificationMeta(kind: NotificationKind): { group: NotificationGroup; severity: NotificationSeverity | null; actionLabel: string; destination: NotificationDestination }`
  - `NOTIFICATION_SEVERITY_LABELS: Record<NotificationSeverity, string>` = `{ critical: 'Crítico', attention: 'Atenção' }`
  - `NOTIFICATION_FILTER_LABELS: Record<NotificationFilter, string>` = `{ all: 'Todas', alerts: 'Alertas', goals: 'Metas' }`
  - `NOTIFICATIONS_QUERY_KEY = ['notifications'] as const`
  - `notificationFilterCounts(list: AppNotification[]): Record<NotificationFilter, number>`
  - `notificationCenter(list: AppNotification[], filter: NotificationFilter, now: Date): { featured: AppNotification | null; sections: { title: string; items: AppNotification[] }[] }`
  - `notificationTimeLabel(iso: string, now: Date): string`

- [ ] **Step 1: Write the failing tests** (fixture helper `item(over)` like `apps/web/src/components/notifications-bell.test.tsx`; `now = new Date('2026-12-21T15:00:00.000Z')` = 12:00 in São Paulo)

```ts
it.each([
  ['SPENDABLE_NEGATIVE', 'alerts', 'critical', 'Ver Início', 'home'],
  ['CATEGORY_EXCEEDED', 'alerts', 'critical', 'Ajustar limite', 'planning'],
  ['CATEGORY_WARNING', 'alerts', 'attention', 'Ver limite', 'planning'],
  ['PURCHASE_AFFORDABLE', 'alerts', null, 'Ver no consultor', 'advisor'],
  ['GOAL_REMINDER', 'goals', null, 'Ver metas', 'goals'],
  ['GOAL_COMPLETED', 'goals', null, 'Ver metas', 'goals'],
])('maps %s', (kind, group, severity, actionLabel, destination) => {
  expect(notificationMeta(kind)).toEqual({ group, severity, actionLabel, destination })
})

it('counts each filter over the whole list, featured included', () => {
  // 2 alerts (one critical unread) + 1 goal
  expect(notificationFilterCounts(list)).toEqual({ all: 3, alerts: 2, goals: 1 })
})

it('features the most recent unread critical and removes it from the sections')
// list: CATEGORY_EXCEEDED unread 14:00Z, SPENDABLE_NEGATIVE unread 10:00Z, GOAL_REMINDER
// → featured is the CATEGORY_EXCEEDED one; it is absent from every section; SPENDABLE_NEGATIVE stays in "Hoje"

it('does not feature a read critical; it stays in its section')
it('never features under "goals" and filters items by group')
it('features under "alerts" the same item as under "all"')

it('groups by São Paulo day: Hoje, Ontem, Esta semana, Mais antigos, hiding empty ones', () => {
  // createdAt: '2026-12-21T02:30:00.000Z' (20/12 23:30 SP) → 'Ontem'
  //            '2026-12-21T03:30:00.000Z' (21/12 00:30 SP) → 'Hoje'
  //            '2026-12-15T15:00:00.000Z' (6 days)          → 'Esta semana'
  //            '2026-12-14T15:00:00.000Z' (7 days)          → 'Mais antigos'
  expect(notificationCenter(list, 'all', now).sections.map((s) => s.title))
    .toEqual(['Hoje', 'Ontem', 'Esta semana', 'Mais antigos'])
})
it('keeps API order (newest first) inside a section')
it('returns no sections and no featured for an empty list')

it.each([
  ['2026-12-21T14:59:30.000Z', 'Agora mesmo'],
  ['2026-12-21T14:15:00.000Z', 'Há 45 min'],
  ['2026-12-21T04:00:00.000Z', 'Há 11 h'],
  ['2026-12-20T15:00:00.000Z', '20/12/2026'],
])('time label for %s', (iso, label) => {
  expect(notificationTimeLabel(iso, now)).toBe(label)
})
```

- [ ] **Step 2: Run `pnpm --filter @myfinances/core test notifications-presentation`** — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** in `notifications-presentation.ts`. Day difference = `daysBetween(todayInSaoPaulo(new Date(createdAt)), todayInSaoPaulo(now))`: 0 Hoje, 1 Ontem, 2–6 Esta semana, else Mais antigos. Time label: < 1 min "Agora mesmo", < 60 min "Há N min", same São Paulo day "Há N h", else `formatDateTimeToDate`. Featured only for filters `all` and `alerts`.
- [ ] **Step 4: Run the core tests, `pnpm --filter @myfinances/core typecheck` and `pnpm --filter @myfinances/core lint`** — Expected: all pass.
- [ ] **Step 5: Commit** `feat(core): regras da central de avisos`

---

### Task 2: Web page `/avisos`

**Files:**
- Create: `apps/web/src/pages/notifications.tsx`, `apps/web/src/pages/notifications.test.tsx`
- Modify: `apps/web/src/router.tsx` (route `/avisos` inside the authenticated layout, next to `/perfil`)

**Interfaces:**
- Consumes: everything from Task 1 via `@myfinances/core`; `getNotifications`, `markNotificationsRead` via `@/http/notifications` (re-export of core).
- Produces: route `/avisos`; destination map `home → '/'`, `planning → '/planejamento'`, `advisor → '/consultor'`, `goals → '/metas'`, kept inside the page file.

Layout (Stitch "Central de Notificações IA", single centered column, `max-w-2xl`): title "Avisos"; "Marcar lidas" button (disabled when `unreadCount === 0` or while pending); filter pills "Todas (N)", "Alertas (N)", "Metas (N)" as toggle buttons with `aria-pressed`; featured card (title, body, severity badge, time label, action button); day sections with heading and items (title, body, time label, severity badge when any, "Nova" when unread, action as a `Link`); empty state "Nenhum aviso por aqui."; error state "Não foi possível carregar os avisos." with "Tentar novamente" (refetch); footer link "Gerenciar limites" → `/planejamento`. Query `{ queryKey: NOTIFICATIONS_QUERY_KEY, queryFn: getNotifications, refetchInterval: 60_000 }`; mark mutation invalidates the key; mark error → `toast.error('Não foi possível marcar os avisos como lidos.')`.

- [ ] **Step 1: Write failing tests** (mock `@/http/notifications` as the bell test does; render inside `MemoryRouter` + `QueryClientProvider`):
  - renders sections "Hoje"/"Ontem" with items and the featured critical once (`getAllByText(title)` length 1).
  - "Alertas" pill hides goal items and shows `aria-pressed="true"`; "Metas" hides the featured card.
  - action button of a CATEGORY_WARNING item is a link to `/planejamento` named "Ver limite".
  - shows "Crítico", "Atenção" and "Nova" badges where expected.
  - "Marcar lidas" calls `markNotificationsRead` once on a double click and is disabled with `unreadCount: 0`.
  - opening the page does not call `markNotificationsRead`.
  - empty list → "Nenhum aviso por aqui."; rejected `getNotifications` → error text and "Tentar novamente" calls it again.
- [ ] **Step 2: Run `pnpm --filter web test notifications.test`** — Expected: FAIL.
- [ ] **Step 3: Implement the page and route.**
- [ ] **Step 4: Run `pnpm --filter web test`, `pnpm --filter web lint`, `pnpm --filter web build`** — Expected: pass (run the web suite alone; in parallel with the API OCR suite it times out).
- [ ] **Step 5: Commit** `feat(web): central de avisos em /avisos`

---

### Task 3: Web bell and Web Push click

**Files:**
- Modify: `apps/web/src/components/notifications-bell.tsx`, `apps/web/src/components/notifications-bell.test.tsx`, `apps/web/public/sw.js`

**Interfaces:**
- Consumes: `NOTIFICATIONS_QUERY_KEY`, `notificationTimeLabel` from Task 1; route `/avisos` from Task 2.

Changes: dropdown lists only the 5 most recent (time label from core instead of the plain date); adds "Marcar lidas" item (only when `unreadCount > 0`, disabled while pending) and "Ver todos" link to `/avisos`; opening no longer marks read; badge and the "Receber avisos no navegador" option stay. In `sw.js` `notificationclick`, `openWindow('/avisos')` instead of `'/'` (an open tab is still only focused; there is no service-worker test infrastructure, so this one line is verified by reading).

- [ ] **Step 1: Update tests.** The existing test "abrir o menu lista os avisos e marca como lidos uma vez" encodes the old behavior the approved spec removes: replace it (do not weaken others) with "abrir o menu não marca como lidos"; add "mostra só os 5 mais recentes" (7 items → 5 titles), "'Marcar lidas' marca uma vez", "'Ver todos' leva a /avisos" (render in `MemoryRouter`). Keep the badge and push tests.
- [ ] **Step 2: Run `pnpm --filter web test notifications-bell`** — Expected: new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `pnpm --filter web test`, lint and build** — Expected: pass.
- [ ] **Step 5: Commit** `feat(web): sino leva à central e não marca lidos ao abrir`

---

### Task 4: App notifications screen

**Files:**
- Create: `apps/mobile/src/notifications/notifications-screen.tsx`, `apps/mobile/src/notifications/notifications-screen.test.tsx`, `apps/mobile/app/notifications.tsx` (re-export)
- Modify: `apps/mobile/src/auth/session-stack.tsx` (`<Stack.Screen name="notifications" />`), `apps/mobile/src/test-utils/auth-app.tsx` (route `notifications`)

**Interfaces:**
- Consumes: Task 1 via `@myfinances/core`; `getNotifications`, `markNotificationsRead` from `@myfinances/core/http/notifications`.
- Produces: route `/notifications`. Destination map: `home → '/(tabs)'`, `planning → '/planning'`, `advisor → '/(tabs)/advisor'`, `goals → '/(tabs)/goals'` (use the typed-route strings the app already uses for those tabs; regenerate `.expo/types` by briefly running `expo start` if typed routes complain).

Same content as the web page (Task 2), mobile layout from the Stitch screen: back arrow ("Voltar", `router.back()`), header "Avisos", "Marcar lidas", horizontal pills, featured card, sections, footer "Gerenciar limites" → `/planning`. Pull-to-refresh (`RefreshControl` → refetch). Loading indicator, error "Não foi possível carregar os avisos." with "Tentar novamente", empty "Nenhum aviso por aqui.". Mark error → `Alert.alert` with "Não foi possível marcar os avisos como lidos." (follow the pattern other mobile screens use for mutation errors). Query as in Task 2.

- [ ] **Step 1: Write failing tests** with `renderWithApi` + `withFetch` (pattern of `src/recurring/recurring-screen.test.tsx`, `expo-router` mocked with `router.push/back`): same cases as Task 2 Step 1, with the action asserting `router.push('/planning')`, plus "Voltar" calls `router.back()`, and the double-press test asserting a single `POST /notifications/read` in `calls`.
- [ ] **Step 2: Run `pnpm --filter mobile test notifications-screen`** — Expected: FAIL.
- [ ] **Step 3: Implement screen, route file and route registrations.**
- [ ] **Step 4: Run `pnpm --filter mobile test` (alone), `pnpm --filter mobile exec tsc --noEmit`, `pnpm lint`** — Expected: pass.
- [ ] **Step 5: Commit** `feat(mobile): central de avisos`

---

### Task 5: App bell on Início and docs

**Files:**
- Create: `apps/mobile/src/home/notifications-bell.tsx`
- Modify: `apps/mobile/src/home/home-header.tsx` (bell between the eye toggle and "Sincronizar"), `apps/mobile/src/home/home-screen.test.tsx`, `CLAUDE.md`

**Interfaces:**
- Consumes: `NOTIFICATIONS_QUERY_KEY` (Task 1), route `/notifications` (Task 4).

Bell: `Pressable` 44×44 with Ionicons `notifications-outline`, `accessibilityLabel` "Avisos" or "Avisos (N não lidos)", badge "N" / "9+" when unread > 0, `router.push('/notifications')`. Query `{ queryKey: NOTIFICATIONS_QUERY_KEY, queryFn: getNotifications, refetchInterval: 60_000 }` — same cache as the screen.

- [ ] **Step 1: Write failing tests** in `home-screen.test.tsx`: badge "3" with `unreadCount: 3` and label "Avisos (3 não lidos)"; "9+" above 9; no badge at 0; pressing opens `/notifications`; with `GET /notifications` answering 500 the Início still shows the greeting and the bell without badge.
- [ ] **Step 2: Run `pnpm --filter mobile test home-screen`** — Expected: FAIL.
- [ ] **Step 3: Implement.** Make sure the other home-screen tests' fetch handlers still answer (add `/notifications` to their shared handler if they fail on the new request; do not change their assertions).
- [ ] **Step 4: Add to `CLAUDE.md` "Decisões de produto"** one line: "Central de avisos (web `/avisos`, app pelo sino do Início): grupo, gravidade e destino saem do tipo do aviso (core, sem mudar a API); nada marca lido sozinho, só "Marcar lidas"; sem push no celular enquanto não houver deploy."
- [ ] **Step 5: Run `pnpm --filter mobile test` (alone), mobile `tsc --noEmit`, `pnpm lint`, `pnpm build`** — Expected: pass.
- [ ] **Step 6: Commit** `feat(mobile): sino de avisos no Início`
