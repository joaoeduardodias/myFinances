# FINORA Fundação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pacotes compartilhados (`@myfinances/tokens`, `@myfinances/core`), tema FINORA e navegação nova no web, sessão mobile na API e `apps/mobile` em Expo com login, 5 abas e tema.

**Architecture:** Tokens num objeto TS, com CSS gerado e versionado para o web e variáveis via `vars()` para o NativeWind. O cliente HTTP vai para o core com um adaptador de sessão injetado; os módulos de rota do web viram reexportações finas (os testes de página continuam mockando `@/http/*`). A API ganha um modo `client: "mobile"` no login/cadastro e duas rotas `/mobile/sessions/*` que leem o refresh token do corpo.

**Tech Stack:** pnpm + Turborepo, TypeScript, ky, Vitest, Fastify + Prisma, Vite + React 19 + Tailwind 4, Expo + Expo Router + NativeWind + jest-expo + @testing-library/react-native, expo-secure-store.

**Spec:** `docs/superpowers/specs/2026-12-08-finora-fundacao-design.md` (programa: `docs/superpowers/specs/2026-12-08-finora-programa-design.md`)

## Global Constraints

- Identificadores, nomes de teste, comentários técnicos e mensagens de log em inglês; textos de tela em pt-BR. Comentários seguem o estilo do repo (pt-BR é aceito nos existentes; código novo pode manter pt-BR por consistência com o arquivo).
- Conventional Commits em pt-BR, imperativo (`feat(core): ...`).
- Valores do tema exatamente os da tabela da spec; se um par reprovar no teste de contraste, ajustar só a claridade da cor de primeiro plano, mantendo o tom, e anotar no comentário do papel em `themes.ts`.
- Contraste mínimo: 4,5:1 para texto, 3:1 para ícones/cores de categoria, contra o fundo onde aparecem (cor com alfa é composta sobre esse fundo).
- Tema padrão: escuro; opções Escuro/Claro/Sistema (labels de tela: "Escuro", "Claro", "Sistema").
- Sessão web inalterada: refresh em cookie `httpOnly` `SameSite=Strict` em `/sessions`, `assertTrustedOrigin` nas rotas `/sessions/refresh` e `/sessions/logout`.
- Mobile: refresh token só em `expo-secure-store`; access token só em memória.
- Nenhum teste existente é alterado, exceto: (a) testes que se movem junto com o módulo que testam (mesmas asserções, só a forma de injetar o cliente muda); (b) asserções que procuram o texto "Transações" na navegação, que passa a "Extrato".
- Sem deploy, sem build de loja, sem push no celular.

## Review Focus

1. Refresh concorrente no mobile (várias consultas recebendo 401 juntas) gera uma única chamada a `/mobile/sessions/refresh` — teste na Task 3 (core) e na Task 9 (adaptador mobile).
2. Refresh token reutilizado em `/mobile/sessions/refresh` revoga a sessão e a chamada seguinte com o token novo também falha — teste na Task 5.
3. App aberto sem rede ou com a API desligada: a tela mostra erro e não apaga a sessão guardada — teste na Task 9.
4. Tema "Sistema" no mobile acompanha a troca do esquema do aparelho sem reiniciar — teste na Task 8.
5. Login web continua sem devolver `refreshToken` no corpo (nem com `client` ausente nem com `client: "web"`) — teste na Task 5.

---

### Task 1: Pacote `@myfinances/tokens`

**Files:**
- Create: `packages/tokens/package.json`, `packages/tokens/tsconfig.json`, `packages/tokens/src/themes.ts`, `packages/tokens/src/contrast.ts`, `packages/tokens/src/css.ts`, `packages/tokens/src/index.ts`, `packages/tokens/scripts/generate-css.ts`, `packages/tokens/tokens.css` (gerado, versionado)
- Test: `packages/tokens/src/contrast.test.ts`, `packages/tokens/src/themes.test.ts`, `packages/tokens/src/css.test.ts`

**Interfaces:**
- Produces:
  - `type ThemeName = 'light' | 'dark'`
  - `type TokenName` = união dos nomes abaixo
  - `themes: Record<ThemeName, Record<TokenName, string>>`
  - `toCssVariables(theme: Record<TokenName, string>): Record<\`--${TokenName}\`, string>`
  - `renderTokensCss(): string` (blocos `:root{...}` e `.dark{...}`)
  - `tailwindColors: Record<TokenName, string>` → `{ background: 'var(--background)', ... }`
  - `contrastRatio(fg: string, bg: string): number` (aceita `#RRGGBB` e `rgba(r,g,b,a)`; alfa é composto sobre `bg`)
  - `fonts = { display: 'Plus Jakarta Sans', label: 'Inter' }`, `radius = { sm: 8, md: 12, lg: 16, xl: 24 }`
- `package.json`: `"name": "@myfinances/tokens"`, `"main": "src/index.ts"`, `"types": "src/index.ts"`, `"exports": { ".": "./src/index.ts", "./tokens.css": "./tokens.css" }`, scripts `test` (`vitest run`), `lint` (`biome check`), `generate` (`tsx scripts/generate-css.ts`). Mesmo padrão de `packages/env`.

`TokenName` (nomes das variáveis CSS que o web já usa, mais as do FINORA):
`background, foreground, card, card-foreground, popover, popover-foreground, primary, primary-foreground, secondary, secondary-foreground, muted, muted-foreground, accent, accent-foreground, destructive, income, essential, avoidable, emergency, debt, unclassified, border, input, ring, chart-1..chart-5, sidebar, sidebar-foreground, sidebar-primary, sidebar-primary-foreground, sidebar-accent, sidebar-accent-foreground, sidebar-border, sidebar-ring, ink-2, attention, open-finance, surface-elevated, ai-from, ai-to`.

Mapeamento (claro / escuro):
- background #FAF8FF / #0E1626; foreground, card-foreground, popover-foreground, secondary-foreground, accent-foreground, sidebar-foreground, sidebar-accent-foreground #131B2E / #E7ECF5
- card, sidebar #FFFFFF / #162033; popover, surface-elevated #FFFFFF / #26334D
- secondary, muted, accent, sidebar-accent #F2F3FF / #1D2940
- muted-foreground #6E7A73 / #8391A8; ink-2 #3E4943 / #B4BFD1
- primary #047857 / #3DBE8F; primary-foreground, sidebar-primary-foreground #FFFFFF / #04261A; sidebar-primary, ring, sidebar-ring #047857 / #4CC79A
- destructive #DC2626 / #FF8A80; income #059669 / #4CC79A; attention, avoidable #D97706 / #F2B856; open-finance #2563EB / #7AA7FF
- essential #3B5BDB / #8EA8FF; emergency #9333EA / #C49BFF; debt #BE123C / #FF8FA3; unclassified #6E7A73 / #8391A8
- chart-1 #047857 / #4CC79A; chart-2 #0D9488 / #5EC8C0; chart-3 #2563EB / #7AA7FF; chart-4 #D97706 / #F2B856; chart-5 #9333EA / #C49BFF
- border, sidebar-border rgba(15,23,42,0.06) / rgba(226,232,240,0.08); input #BDC9C1 / #2E3B55
- ai-from #065F46 / #064E3B; ai-to #0D9488 / #0F766E

- [ ] **Step 1: Write the failing tests**

`contrast.test.ts`: `contrastRatio('#FFFFFF', '#000000')` ≈ 21 (±0,01); `contrastRatio('#777777', '#FFFFFF')` ≈ 4,48 (±0,01); `contrastRatio('rgba(0,0,0,0.5)', '#FFFFFF')` igual a `contrastRatio('#808080', '#FFFFFF')` (±0,05).

`themes.test.ts`, para cada tema (`it.each(['light','dark'])`):
- texto ≥ 4,5 em: foreground/background, foreground/card, foreground/secondary, foreground/popover, muted-foreground/card, muted-foreground/background, ink-2/card, primary-foreground/primary, sidebar-primary/sidebar, destructive/card, income/card, attention/card, open-finance/card
- branco sobre ai-to e sobre ai-from ≥ 4,5
- ≥ 3 em: essential, avoidable, emergency, debt, unclassified, chart-1..5 contra card; input contra card
- `Object.keys(themes.light)` igual a `Object.keys(themes.dark)`

`css.test.ts`: `renderTokensCss()` contém `--background: #0E1626;` dentro do bloco `.dark` e `--background: #FAF8FF;` no `:root`; `readFileSync('tokens.css','utf8') === renderTokensCss()` (falha com a mensagem "tokens.css is stale: run pnpm --filter @myfinances/tokens generate").

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm --filter @myfinances/tokens test` — Expected: FAIL (módulos inexistentes).

- [ ] **Step 3: Implement `themes.ts`, `contrast.ts` (luminância relativa WCAG 2.1), `css.ts`, `index.ts` e `scripts/generate-css.ts`, depois rodar `pnpm --filter @myfinances/tokens generate`**

`:root` também leva `color-scheme: light;` e `--radius: 0.75rem;`; `.dark` leva `color-scheme: dark;`. Se um par do teste reprovar, aplicar a regra de ajuste das Global Constraints e regenerar.

- [ ] **Step 4: Run tests and lint**

Run: `pnpm --filter @myfinances/tokens test && pnpm --filter @myfinances/tokens lint` — Expected: PASS.

- [ ] **Step 5: Commit**

`git commit -m "feat(tokens): cria tokens FINORA claro e escuro com CSS gerado"`

---

### Task 2: Pacote `@myfinances/core` com utilitários puros

**Files:**
- Create: `packages/core/package.json` (`"name": "@myfinances/core"`, exports `".": "./src/index.ts"`, `"./http/*": "./src/http/*.ts"`), `packages/core/tsconfig.json`, `packages/core/vitest.config.ts` (ambiente node), `packages/core/src/index.ts`
- Move (com `git mv`, testes juntos): `apps/web/src/lib/{format,money,period,sort,types}.ts` → `packages/core/src/`, `apps/web/src/http/{get-api-error-message,get-error-status}.ts` → `packages/core/src/http/`
- Modify: todo import de `@/lib/{format,money,period,sort,types}` e `@/http/{get-api-error-message,get-error-status}` no web → `@myfinances/core`; `apps/web/package.json` (dependência `"@myfinances/core": "workspace:*"`)

**Interfaces:**
- Produces: `@myfinances/core` reexporta `formatBRL` e demais funções de `format.ts`, `parseReaisToCents`, `todayInSaoPaulo` e demais de `period.ts`, `toggleSort`, `Sort`, `SortOrder`, `IsoDate`, `getApiErrorMessage`, `getErrorStatus` com as mesmas assinaturas de hoje.

- [ ] **Step 1: Mover arquivos e testes; trocar `@/lib/types` por import relativo dentro do core**
- [ ] **Step 2: Run** `pnpm --filter @myfinances/core test` — Expected: PASS (mesmos testes de antes, agora no core)
- [ ] **Step 3: Reescrever imports do web e rodar** `pnpm --filter web test && pnpm --filter web build` — Expected: PASS
- [ ] **Step 4: Commit** `git commit -m "refactor(core): move formatação e utilitários para pacote compartilhado"`

---

### Task 3: Cliente HTTP compartilhado com adaptador de sessão

**Files:**
- Create: `packages/core/src/http/client.ts`
- Test: `packages/core/src/http/client.test.ts`
- Modify: `apps/web/src/http/api.ts` (vira adaptador web + `configureApi`)
- Test (inalterado, deve continuar passando): `apps/web/src/http/api.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface SessionAdapter {
    getAccessToken(): string | undefined
    /** Renova e guarda o access token novo; lança HTTPError 400/401 se a sessão foi recusada. */
    refreshAccessToken(): Promise<string>
    onSessionEnded(): void
  }
  export function createApiClient(options: {
    baseUrl: string
    credentials?: RequestCredentials
    isRefreshRequest: (url: URL) => boolean
    session: SessionAdapter
  }): KyInstance
  export function configureApi(client: KyInstance): void
  export function getApi(): KyInstance // lança Error('API client is not configured') se não configurado
  ```
- `createApiClient` leva toda a lógica do `afterResponse` atual do web: uma promise de renovação compartilhada, re-leitura do token após falha (outra aba), encerramento só em 400/401 da renovação, e sem repetição automática quando a renovação falhou por rede/5xx.
- Web: `api.ts` exporta `api = createApiClient({ baseUrl: VITE_API_URL ?? 'http://localhost:3333', credentials: 'include', isRefreshRequest: url => url.pathname.endsWith('/sessions/refresh'), session: { getAccessToken: getToken, refreshAccessToken: <POST sessions/refresh com credentials include, setToken>, onSessionEnded: endSession } })` e chama `configureApi(api)`.

- [ ] **Step 1: Write failing tests** em `client.test.ts` com `fetch` falso (injetado via `ky` `fetch` option ou `vi.stubGlobal('fetch')`):
  - `sends the access token as a Bearer header`
  - `refreshes once for parallel 401s and retries each request with the new token` (3 requisições → `refreshAccessToken` chamado 1 vez; as 3 terminam 200)
  - `ends the session when the refresh is refused with 401` (`onSessionEnded` chamado 1 vez)
  - `rethrows without ending the session when the refresh fails with 503` (erro sobe, `onSessionEnded` não chamado, a requisição original não é repetida)
  - `retries with the token another tab stored when its own refresh loses the race`
  - `does not refresh when the 401 came from a request without token`
  - `getApi throws before configureApi`
- [ ] **Step 2: Run** `pnpm --filter @myfinances/core test client` — Expected: FAIL
- [ ] **Step 3: Implement `client.ts`; reescrever `apps/web/src/http/api.ts` sobre ele**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/core test && pnpm --filter web test` — Expected: PASS (incluindo `apps/web/src/http/api.test.ts` sem alteração)
- [ ] **Step 5: Commit** `git commit -m "refactor(core): cliente HTTP compartilhado com sessão injetada"`

---

### Task 4: Módulos de rota no core

**Files:**
- Move: `apps/web/src/http/{advisor,analysis,auth,cards,connections,dashboard,limits,notifications,payslips,push,recurrences,transactions}.ts` → `packages/core/src/http/`, com `advisor.test.ts` e `sync-timeout.test.ts`
- Create: `packages/core/src/queries.ts`
- Modify: cada arquivo movido troca `import { api } from './api'` por `getApi()` no corpo das funções
- Create (no lugar dos movidos): `apps/web/src/http/<mesmo nome>.ts` com exatamente
  ```ts
  import './api'
  export * from '@myfinances/core/http/<mesmo nome>'
  ```
- Test: `packages/core/src/queries.test.ts`

**Interfaces:**
- Consumes: `getApi()` (Task 3)
- Produces: as mesmas funções e tipos de hoje (`getDashboard(): Promise<Dashboard>`, `signInWithPassword`, `createUser`, `getProfile`, `logout`, …); `dashboardQuery(): { queryKey: ['dashboard'], queryFn: () => Promise<Dashboard> }` em `queries.ts`, exportado pelo índice do core. Conferir a chave usada hoje no web para o painel e usar a mesma.

- [ ] **Step 1: Write failing test** `dashboardQuery uses the dashboard key and calls GET dashboard` (cliente configurado com fetch falso; `queryFn()` resolve o corpo devolvido; requisição em `/dashboard`)
- [ ] **Step 2: Run** `pnpm --filter @myfinances/core test queries` — Expected: FAIL
- [ ] **Step 3: Mover os módulos, adaptar `advisor.test.ts` e `sync-timeout.test.ts` para configurar o cliente com `configureApi` em vez de `vi.mock('./api')` (mesmas asserções), criar os reexportadores do web e `queries.ts`**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/core test && pnpm --filter web test && pnpm --filter web build` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "refactor(core): move chamadas da API para o pacote compartilhado"`

---

### Task 5: Sessão mobile na API

**Files:**
- Modify: `apps/api/src/http/routes/auth/authenticate-with-password.ts`, `apps/api/src/http/routes/auth/create-user.ts`, `apps/api/src/http/server.ts` (registrar rotas novas)
- Create: `apps/api/src/http/routes/auth/mobile-refresh-session.ts`, `apps/api/src/http/routes/auth/mobile-logout.ts`
- Test: `apps/api/src/http/routes/auth/authenticate-with-password.test.ts` (casos novos), `create-user.test.ts` (casos novos), `mobile-refresh-session.test.ts`, `mobile-logout.test.ts`, `apps/api/src/http/routes/auth/mobile-session.integration.test.ts`

**Interfaces:**
- Login (`POST /sessions/password`) e cadastro (`POST /users`): body ganha `client: z.enum(['web', 'mobile']).optional()`; resposta 201 `{ token: string, refreshToken?: string }`. Com `client: 'mobile'`: `refreshToken` no corpo e **sem** `Set-Cookie`. Ausente ou `'web'`: igual a hoje, sem `refreshToken` no corpo.
- `POST /mobile/sessions/refresh` body `{ refreshToken: z.string().min(1) }` → 201 `{ token, refreshToken }` (rotação do `createUserSessionService`); `UserSessionError` → 401 com a mensagem do erro. Sem `assertTrustedOrigin`.
- `POST /mobile/sessions/logout` body `{ refreshToken: z.string().min(1) }` → 204; revoga pela `service.logout`. Token desconhecido também 204.
- Mesmo rate limit das rotas equivalentes do web (login usa `loginRateLimit`; refresh e logout sem limite, como hoje).

- [ ] **Step 1: Write failing tests**
  - login: `returns the refresh token in the body and sets no cookie for mobile clients`; `keeps the refresh token out of the body for web clients` (com `client` ausente e com `'web'`)
  - cadastro: os mesmos dois casos
  - mobile refresh: `rotates the session and returns a new pair`; `rejects an unknown token with 401`; `rejects a reused token with 401 and revokes the session` (a chamada seguinte com o token novo → 401); `rejects a missing token with 400`; `does not require an Origin header`
  - mobile logout: `revokes the session and returns 204`; `returns 204 for an unknown token`; `rejects a missing token with 400`
  - integração (Postgres real): login mobile → refresh → refresh com o token antigo (401) → refresh com o novo (401, revogado) → novo login → logout → refresh (401)
- [ ] **Step 2: Run** `pnpm --filter @myfinances/api test auth` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter @myfinances/api test && pnpm --filter @myfinances/api test:integration && pnpm --filter @myfinances/api lint` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(api): sessão do app nativo com refresh token no corpo"`

---

### Task 6: Tema FINORA no web

**Files:**
- Modify: `apps/web/src/index.css` (remover os blocos `:root` e `.dark` de cores; `@import '@myfinances/tokens/tokens.css'`; fontes; mapear `ink-2`, `attention`, `open-finance`, `surface-elevated`, `ai-from`, `ai-to` em `@theme inline`), `apps/web/index.html` (link das fontes Google Plus Jakarta Sans 400/600/700 e Inter 500/600; metas `theme-color` #FAF8FF e #0E1626), `apps/web/src/components/theme-provider.tsx` (`THEME_COLORS = { light: '#FAF8FF', dark: '#0E1626' }` vindo de `themes` do pacote), `apps/web/package.json` (dependência `@myfinances/tokens`)
- Test: `apps/web/src/components/theme-provider.test.tsx` (caso novo)

**Interfaces:**
- Consumes: `themes` e `tokens.css` (Task 1)
- `--font-sans: 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif`; `--font-label: 'Inter', ui-sans-serif, system-ui, sans-serif`.

- [ ] **Step 1: Write failing test** `sets the theme-color meta to the FINORA background of the active theme` (escuro → `#0E1626`; claro → `#FAF8FF`)
- [ ] **Step 2: Run** `pnpm --filter web test theme-provider` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web build && pnpm --filter web lint` — Expected: PASS
- [ ] **Step 5: Verificação visual pelo João** com `pnpm dev`: Início, Transações, Análise e um diálogo nos dois temas. Registrar no relatório o que ele apontar.
- [ ] **Step 6: Commit** `git commit -m "feat(web): aplica tema e fontes FINORA"`

---

### Task 7: Navegação FINORA no web

**Files:**
- Modify: `apps/web/src/components/app-sidebar.tsx`, `apps/web/src/components/app-layout.tsx`, `apps/web/src/router.tsx`
- Create: `apps/web/src/components/bottom-nav.tsx`, `apps/web/src/pages/advisor.tsx`, `apps/web/src/pages/goals.tsx`, `apps/web/src/pages/profile.tsx`
- Test: `apps/web/src/components/app-sidebar.test.tsx`, `apps/web/src/components/bottom-nav.test.tsx`, `apps/web/src/pages/profile.test.tsx`

**Interfaces:**
- Seções principais (rótulo → rota): Início → `/`, Extrato → `/transacoes`, Consultor → `/consultor`, Metas → `/metas`, Perfil → `/perfil`.
- Grupo "Mais" na barra lateral: Análise `/analise`, Limites `/limites`, Cartões `/cartoes`, Recorrentes `/recorrentes`, Holerites `/holerites`, Conexões `/conexoes`.
- `/consultor` renderiza o `AdvisorChat` existente em página cheia; `/metas` renderiza o `AdvisorGoals` existente; `/perfil` mostra o seletor de tema (Escuro/Claro/Sistema), os links do grupo "Mais" e o botão "Sair".
- `BottomNav` só é renderizado quando `useIsMobile()` é verdadeiro (a barra lateral some nesse caso); Consultor fica no centro, destacado com o gradiente `ai-from → ai-to`.

- [ ] **Step 1: Write failing tests**
  - sidebar: `lists the five FINORA sections and the "Mais" group in order`; `marks Extrato as active on /transacoes`
  - bottom nav: `renders the five sections when the viewport is mobile` (stub de `matchMedia` com `matches: true`); `is not rendered on desktop`
  - profile: `changes the theme to light`; `signs out`; `links to every "Mais" page`
- [ ] **Step 2: Run** `pnpm --filter web test app-sidebar bottom-nav profile` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter web test && pnpm --filter web build && pnpm --filter web lint` — Expected: PASS; testes existentes que procuravam "Transações" na navegação foram ajustados só nesse texto (listar no commit)
- [ ] **Step 5: Commit** `git commit -m "feat(web): navegação FINORA com cinco seções e barra inferior no celular"`

---

### Task 8: Esqueleto `apps/mobile` com tema

**Files:**
- Create: `apps/mobile/` pelo template oficial do Expo com Expo Router e TypeScript (versão estável mais nova); `apps/mobile/metro.config.js` (monorepo: `watchFolders` na raiz, `nodeModulesPaths`), `apps/mobile/tailwind.config.js` (preset NativeWind; `theme.extend.colors = tailwindColors` de `@myfinances/tokens`), `apps/mobile/global.css`, `apps/mobile/babel.config.js`, `apps/mobile/src/theme/theme-provider.tsx`, `apps/mobile/jest.config.js` (preset `jest-expo`), `apps/mobile/.env.example` (`EXPO_PUBLIC_API_URL=http://192.168.0.10:3333` com comentário: IP do PC na mesma rede)
- Modify: `.npmrc` só se o Metro exigir (`node-linker=hoisted`); registrar a escolha no CLAUDE.md na Task 10
- `apps/mobile/package.json`: `"name": "mobile"`, scripts `dev` (`expo start`), `test` (`jest`), `lint` (`biome check app src`), `build` (`tsc --noEmit`)
- Test: `apps/mobile/src/theme/theme-provider.test.tsx`

**Interfaces:**
- Consumes: `themes`, `toCssVariables`, `tailwindColors`, `fonts` (Task 1)
- Produces: `ThemeProvider` e `useTheme(): { theme: 'dark'|'light'|'system'; resolved: 'dark'|'light'; setTheme(t): void }`; persiste em `@react-native-async-storage/async-storage` (não é segredo, não vai no cofre) sob a chave `myfinances-theme`; padrão `dark`; aplica `vars(toCssVariables(themes[resolved]))` na view raiz. Fontes carregadas com `expo-font` (`@expo-google-fonts/plus-jakarta-sans` e `@expo-google-fonts/inter`).

- [ ] **Step 1: Write failing tests** `starts in dark when nothing is stored`; `persists the chosen theme`; `follows the device scheme when set to system and updates when it changes` (mock de `useColorScheme`/`Appearance`)
- [ ] **Step 2: Run** `pnpm --filter mobile test` — Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm --filter mobile test && pnpm --filter mobile build && pnpm --filter mobile lint && pnpm build` — Expected: PASS; `pnpm --filter web build` e testes da API não mudam
- [ ] **Step 5: Commit** `git commit -m "feat(mobile): cria app Expo com tema FINORA"`

---

### Task 9: Login e sessão no mobile

**Files:**
- Create: `packages/core/src/http/mobile-auth.ts` (+ teste), `apps/mobile/src/auth/session.ts`, `apps/mobile/src/auth/auth-provider.tsx`, `apps/mobile/src/http/api.ts`, `apps/mobile/app/(auth)/login.tsx`, `apps/mobile/app/(auth)/register.tsx`, `apps/mobile/app/_layout.tsx` (portão: sem sessão → `(auth)`)
- Test: `packages/core/src/http/mobile-auth.test.ts`, `apps/mobile/src/auth/session.test.ts`, `apps/mobile/app/(auth)/login.test.tsx`, `apps/mobile/app/(auth)/register.test.tsx`

**Interfaces:**
- Core:
  - `signInMobile(c: { email: string; password: string }): Promise<{ token: string; refreshToken: string }>` → `POST sessions/password` com `client: 'mobile'`
  - `signUpMobile(c: { name: string; email: string; password: string }): Promise<{ token: string; refreshToken: string }>` → `POST users` com `client: 'mobile'`
  - `refreshMobileSession(baseUrl: string, refreshToken: string): Promise<{ token: string; refreshToken: string }>` (usa `ky` direto, fora do cliente autenticado)
  - `logoutMobile(refreshToken: string): Promise<void>`
- Mobile `session.ts`: `createMobileSession(store: { get(k): Promise<string|null>; set(k, v): Promise<void>; delete(k): Promise<void> }, baseUrl: string): SessionAdapter & { start(pair): Promise<void>; restore(): Promise<boolean>; end(): Promise<void> }`; chave do cofre `myfinances-refresh-token`; access token em memória. `restore()` com cofre vazio → false; com token → tenta `refreshMobileSession`; recusa 400/401 → apaga o cofre e devolve false; falha de rede/5xx → mantém o cofre e lança.
- Validação dos formulários com React Hook Form + Zod: e-mail válido ("Informe um e-mail válido."), senha obrigatória ("Informe a senha."); no cadastro, nome obrigatório ("Informe seu nome.") e a mesma regra de senha do cadastro web (reusar o schema do web se existir; senão mínimo igual ao da API).

- [ ] **Step 1: Write failing tests**
  - core: `signInMobile sends client mobile and returns both tokens`; `refreshMobileSession posts the token in the body`
  - session: `restore returns false with an empty store`; `restore rotates and stores the new refresh token`; `restore clears the store when the refresh is refused`; `restore keeps the store and throws when the API is unreachable`; `parallel refreshes call the API once`; `end revokes on the API and clears the store`
  - login: `signs in and opens the tabs`; `shows "E-mail ou senha incorretos." from the API`; `shows field errors for an invalid email and an empty password`; `disables the button while signing in`
  - register: `creates the account and opens the tabs`; `shows field errors`
- [ ] **Step 2: Run** `pnpm --filter @myfinances/core test mobile-auth && pnpm --filter mobile test` — Expected: FAIL
- [ ] **Step 3: Implement** (`expo-secure-store` como `store` em produção; fake em memória nos testes)
- [ ] **Step 4: Run** `pnpm --filter @myfinances/core test && pnpm --filter mobile test && pnpm --filter mobile build` — Expected: PASS
- [ ] **Step 5: Commit** `git commit -m "feat(mobile): login, cadastro e sessão guardada no cofre do aparelho"`

---

### Task 10: Abas do mobile e documentação

**Files:**
- Create: `apps/mobile/app/(tabs)/_layout.tsx`, `apps/mobile/app/(tabs)/index.tsx` (Início), `apps/mobile/app/(tabs)/statement.tsx`, `apps/mobile/app/(tabs)/advisor.tsx`, `apps/mobile/app/(tabs)/goals.tsx`, `apps/mobile/app/(tabs)/profile.tsx`
- Modify: `CLAUDE.md` (comandos do mobile, como apontar o celular para a API, escolha do `.npmrc` se houve), `turbo.json` (`EXPO_PUBLIC_*` no `env` do build se necessário)
- Test: `apps/mobile/app/(tabs)/index.test.tsx`, `apps/mobile/app/(tabs)/profile.test.tsx`

**Interfaces:**
- Consumes: `dashboardQuery`, `formatBRL` (core), `useTheme` (Task 8), sessão (Task 9)
- Abas: Início, Extrato, Consultor (centro, destaque com gradiente `ai-from → ai-to`), Metas, Perfil.
- Início: título "Início"; total `banks.totalCents` e, por grupo de `banks.groups`, o nome e cada conta com `name` e `balanceCents` em `formatBRL`; carregando: "Carregando suas contas…"; erro: "Não foi possível carregar suas contas." com botão "Tentar de novo"; sem contas: "Nenhuma conta conectada ainda.".
- Extrato, Consultor, Metas: estado vazio com os textos "O Extrato novo chega na parte 2.", "O Consultor chega na parte 3.", "As Metas chegam na parte 6.".
- Perfil: seletor Escuro/Claro/Sistema e botão "Sair" (chama `end()` da sessão e volta ao login).

- [ ] **Step 1: Write failing tests**
  - início: `shows each account balance from the dashboard`; `shows the error state and retries`; `shows the empty state without accounts`
  - perfil: `switches the theme`; `signs out and returns to login`
- [ ] **Step 2: Run** `pnpm --filter mobile test` — Expected: FAIL
- [ ] **Step 3: Implement e atualizar CLAUDE.md**
- [ ] **Step 4: Run** `pnpm test && pnpm lint && pnpm build` — Expected: PASS
- [ ] **Step 5: Verificação manual do João** no celular na mesma rede: login, Início com saldos, troca de tema, sair.
- [ ] **Step 6: Commit** `git commit -m "feat(mobile): abas FINORA com Início provisório e Perfil"`
