# Bloqueio ao abrir Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O app nativo pede o desbloqueio do aparelho ao abrir e ao voltar depois de 3 minutos fora, quando "Bloquear ao abrir" está ligado no Perfil.

**Architecture:** Um `AppLockProvider` (em `apps/mobile/src/lock/`) guarda a preferência no AsyncStorage, ouve o `AppState` e expõe `locked`/`unlock`/`setEnabled`. O `SessionStack` desenha a `LockScreen` por cima da pilha (sem desmontá-la) quando há sessão e `locked`. A regra de tempo é uma função pura.

**Tech Stack:** Expo SDK 58, `expo-local-authentication`, AsyncStorage, RNTL 14 (render/fireEvent async), Jest.

**Spec:** `docs/superpowers/specs/2026-12-22-finora-bloqueio-ao-abrir-design.md`

## Global Constraints

- Só `apps/mobile`; API, web e core não mudam.
- Textos ao usuário em português; identificadores, logs e testes em inglês.
- Instalar com `pnpm --filter mobile exec expo install expo-local-authentication` (versão do SDK 58, dep direta).
- Limiar de volta: `LOCK_AFTER_BACKGROUND_MS = 180_000` (≥ trava).
- Chave da preferência: `APP_LOCK_STORAGE_KEY = 'myfinances-app-lock'`, valor `'true'`/`'false'`; padrão desligado.
- Preferência ainda não lida = coberto. Falha ao ler = desligado (sem como saber; segue o padrão, com `console.warn`).
- Prompt do sistema: `promptMessage: 'Desbloquear o FINORA'`, `cancelLabel: 'Cancelar'`; sem `disableDeviceFallback` (a senha do aparelho vale).
- Disponível = `getEnrolledLevelAsync()` diferente de `SecurityLevel.NONE`.

## Review Focus

- Cancelar o prompt do sistema não pode destravar nem entrar em laço de prompts: só um pedido automático por travamento; depois, só pelo botão.
- O próprio prompt do sistema joga o app para `inactive`/`background` no iOS: a volta dele não pode contar como "saiu do app" e travar de novo (contar o tempo só a partir de `background`, e ignorar a volta enquanto o pedido está em andamento).
- Sair pela tela de bloqueio encerra a sessão e cai na boas-vindas, sem a tela de bloqueio por cima.
- Toque duplo em "Desbloquear" não abre dois prompts.
- Ligar a opção com o desbloqueio cancelado deixa a opção desligada.

---

### Task 1: Regra de tempo e dependência

**Files:**
- Create: `apps/mobile/src/lock/lock-rules.ts`, `apps/mobile/src/lock/lock-rules.test.ts`
- Modify: `apps/mobile/package.json` (dep), `apps/mobile/jest.setup.ts` (mock)

**Interfaces:**
- Produces: `LOCK_AFTER_BACKGROUND_MS: number`; `shouldLockOnReturn(backgroundedAt: number | null, now: number): boolean` (`null` = não esteve em segundo plano → `false`).
- Produces (mock em `jest.setup.ts`): `jest.mock('expo-local-authentication', ...)` com `authenticateAsync: jest.fn(async () => ({ success: true }))`, `getEnrolledLevelAsync: jest.fn(async () => 1)`, `SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 }`. Testes trocam o retorno por chamada.

- [ ] **Step 1: Testes** — `shouldLockOnReturn`: `(null, 100_000)` → false; `(0, 179_999)` → false; `(0, 180_000)` → true; `(0, 3_600_000)` → true.
- [ ] **Step 2:** `pnpm --filter mobile test lock-rules` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar; instalar a dep; acrescentar o mock com comentário curto ("native module; tests set each result").
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(mobile): regra de tempo do bloqueio ao abrir"`

### Task 2: `AppLockProvider` e tela de bloqueio no portão

**Files:**
- Create: `apps/mobile/src/lock/app-lock.tsx`, `apps/mobile/src/lock/lock-screen.tsx`, `apps/mobile/src/lock/app-lock.test.tsx`
- Modify: `apps/mobile/app/_layout.tsx` (envolver `AuthProvider` com `AppLockProvider`, dentro do `QueryClientProvider`), `apps/mobile/src/test-utils/auth-app.tsx` (mesmo lugar no `TestRoot`), `apps/mobile/src/auth/session-stack.tsx`

**Interfaces:**
- Consumes: Task 1.
- Produces: `AppLockProvider({ children })`; `useAppLock(): { enabled: boolean; locked: boolean; available: boolean | null; unlock(): Promise<void>; setEnabled(next: boolean): Promise<boolean> }`. `setEnabled(true)` pede o desbloqueio e devolve se ligou; `setEnabled(false)` desliga sem pedir; `available` `null` até `getEnrolledLevelAsync` responder. Sem provider: `enabled=false, locked=false` (renders isolados).
- Produces: `APP_LOCK_STORAGE_KEY`; `LockScreen()` (usa `useAppLock` e `useAuth().signOut`).

Comportamento: `locked` começa `true` até ler a chave; depois `enabled && !unlockedThisSession`. Ao ir para `background` grava `Date.now()`; ao voltar para `active`, se `shouldLockOnReturn` e `enabled` e sem pedido em andamento, trava. A `LockScreen` chama `unlock()` uma vez ao aparecer travada; `unlock` ignora chamadas com pedido em andamento. No `SessionStack`, com `status === 'signedIn'` e `locked`, renderizar `<LockScreen />` em `View` absoluta (`absolute inset-0`) depois da `Stack`; sem sessão nunca.

Textos da `LockScreen`: título `FINORA bloqueado`, linha `Desbloqueie para ver suas finanças.`, botões `Desbloquear` (SubmitButton) e `Sair`.

- [ ] **Step 1: Testes** em `app-lock.test.tsx`, com `renderAuthApp` e sessão guardada (como `session-stack.test.tsx`), `AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, 'true')` antes:
  - `opens the app without the lock screen when the option is off`
  - `unlocks on open when the device authentication succeeds` → `authenticateAsync` chamado 1×, `Tela inicial` visível, `FINORA bloqueado` ausente
  - `stays locked with an unlock button when authentication is cancelled` → `{ success: false, error: 'user_cancel' }`; `FINORA bloqueado` e `Desbloquear` visíveis; `authenticateAsync` chamado 1× (sem laço); tocar `Desbloquear` com sucesso → destrava
  - `signs out from the lock screen` → tocar `Sair` → `Começar agora` visível, sem `FINORA bloqueado`, refresh token apagado
  - `locks again after three minutes in the background` e `does not lock after a short trip to the background` → `jest.spyOn(Date, 'now')` e disparar o listener do `AppState` (`jest.spyOn(AppState, 'addEventListener')` capturando o handler) com `background` e depois `active`; 180 000 ms → trava; 60 000 ms → não
  - `ignores the return from the system prompt` → durante um `authenticateAsync` pendente, disparar `background`→`active` com 300 000 ms e conferir uma só chamada
  - `does not lock without a session`
- [ ] **Step 2:** `pnpm --filter mobile test app-lock` → FAIL.
- [ ] **Step 3:** Implementar provider, tela e portão.
- [ ] **Step 4:** `pnpm --filter mobile test` → tudo PASS (os testes existentes não ligam a opção).
- [ ] **Step 5:** `git commit -m "feat(mobile): bloqueio ao abrir com o desbloqueio do aparelho"`

### Task 3: Opção no Perfil

**Files:**
- Modify: `apps/mobile/src/tabs/profile-screen.tsx`, `apps/mobile/src/tabs/profile-screen.test.tsx`

**Interfaces:**
- Consumes: `useAppLock()` da Task 2.

Depois do bloco Tema: `Switch` do React Native com `accessibilityLabel="Bloquear ao abrir"`, `value={enabled}`, `disabled={available === false || saving}`; abaixo, `Pede a senha do celular ao abrir o app.` ou, sem senha, `Cadastre uma senha no celular para usar o bloqueio.`; se ligar falhar (cancelado), `Não foi possível confirmar o desbloqueio.` com `accessibilityRole="alert"`.

- [ ] **Step 1: Testes** em `profile-screen.test.tsx`:
  - `turns the lock on after the device confirms` → `fireEvent(switch, 'valueChange', true)` → `authenticateAsync` 1×, switch `true`, `AsyncStorage` com `'true'`
  - `keeps the lock off when the confirmation is cancelled` → `{ success: false }` → switch `false`, alerta visível, chave não gravada como `'true'`
  - `turns the lock off without asking` → começa `'true'` (e destrava no início), desligar → sem nova chamada, chave `'false'`
  - `disables the option on a device without a passcode` → `getEnrolledLevelAsync` → `0`; switch desabilitado e texto de cadastrar senha
- [ ] **Step 2:** `pnpm --filter mobile test profile-screen` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `pnpm --filter mobile test && pnpm --filter mobile lint && pnpm --filter mobile exec tsc --noEmit` → PASS.
- [ ] **Step 5:** Acrescentar ao CLAUDE.md, em Decisões de produto, uma linha: bloqueio ao abrir só no app, pelo desbloqueio do aparelho (sem PIN próprio), ao abrir e ao voltar depois de 3 min; Face ID fica para o build de desenvolvimento (`NSFaceIDUsageDescription`). `git commit -m "feat(mobile): opção de bloquear ao abrir no Perfil"`
