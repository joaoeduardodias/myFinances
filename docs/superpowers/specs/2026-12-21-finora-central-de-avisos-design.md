# FINORA — Central de avisos (web + app)

Date: 2026-12-21. Status: design approved in conversation (option 1), pending doc approval.

## Intent

The API already stores notifications (6 kinds, rule-based, no AI) and the web shows the
30 most recent in a small bell dropdown that marks everything read on open. The app shows
nothing. João wants a real notification center, following the Stitch screen
"Central de Notificações IA" (mobile, opened from the bell in the Início header), on both
the app and the web (parity is a standing product decision).

Success: on either platform João opens the bell, sees what happened grouped by day, can
filter alerts vs goals, sees how serious each one is, and jumps straight to the screen
where he can act on it.

## Goals

- New screen in the app (stack route `notifications`, opened from a bell with unread badge
  in the Início header, next to the profile) and a new web page `/avisos`.
- Same content and rules on both, from shared presentation logic in `packages/core`.
- Filters "Todas", "Alertas", "Metas", each with its count.
- Severity badge per notification: "Crítico" or "Atenção" (none for informative ones).
- Featured card at the top: the most recent **unread** critical notification, if any (it
  is not repeated in the day list).
- Day sections: "Hoje", "Ontem", "Esta semana" (2–6 days ago), "Mais antigos", by
  America/Sao_Paulo calendar day; empty sections are hidden.
- Each notification has one action button that navigates to the right screen.
- Unread notifications show a "Nova" marker; a "Marcar lidas" button marks all as read
  (existing `POST /notifications/read`). Opening the center or the bell no longer marks
  anything read by itself.
- Footer link "Gerenciar limites" to Planejamento.

## Non-goals / anti-goals

- No new notification kinds (sync concluída, assinatura duplicada, rendimento diário):
  later, each needs its own rule.
- Nothing that moves money: no "Sim, transferir", no "Cancelar uma das cobranças".
- No AI: no fatura projection chart, no "IA" in labels (these are rule alerts).
- No API or schema change: group, severity and destination derive from `kind`.
- No pagination: still the 30 most recent from the API.
- No mobile push (needs a published app; no deploy yet). Web Push stays as is.
- No per-item read or delete.

## Mapping (core, by kind)

| kind | group | severity | action label | destination |
|---|---|---|---|---|
| SPENDABLE_NEGATIVE | Alertas | Crítico | Ver Início | web `/`, app Início tab |
| CATEGORY_EXCEEDED | Alertas | Crítico | Ajustar limite | Planejamento |
| CATEGORY_WARNING | Alertas | Atenção | Ver limite | Planejamento |
| PURCHASE_AFFORDABLE | Alertas | none | Ver no consultor | Consultor |
| GOAL_REMINDER | Metas | none | Ver metas | Metas |
| GOAL_COMPLETED | Metas | none | Ver metas | Metas |

Destination is a platform-neutral key (`home | planning | advisor | goals`); each app maps
it to its own route (web: `/`, `/planejamento`, `/consultor`, `/metas`; app: tabs index,
`/planning`, advisor tab, goals tab).

Core also provides: filter counts, the featured pick, and grouping into day sections given
`now` (testable without the clock). Relative time label per item: "Agora mesmo" (< 1 min),
"Há N min", "Há N h" (same day), then the date (existing core date formatting).

## Web

- `/avisos` page in the authenticated layout, same structure as the Stitch screen adapted
  to a wide layout (single centered column is fine).
- The header bell keeps the unread badge and the Web Push "Receber avisos no navegador"
  option; its dropdown shows the 5 most recent plus "Ver todos" → `/avisos`, and no longer
  marks read on open.
- Data: existing `['notifications']` query (refetch 60 s, service-worker message refresh);
  "Marcar lidas" invalidates it, disabled while sending and when nothing is unread; error
  → toast.

## App

- Bell with badge in the Início header (accessibility label "Avisos" / "Avisos (N não
  lidos)"), opens the `notifications` stack route (registered in `session-stack.tsx` and
  `test-utils/auth-app.tsx`; `app/notifications.tsx` only re-exports).
- Screen: back arrow, title "Avisos", "Marcar lidas", filter pills, featured card, day
  sections, footer link. Pull-to-refresh. Loading, error with "Tentar novamente", empty
  state ("Nenhum aviso por aqui." per filter).
- Uses the core client `@myfinances/core/http/notifications`.

## States and edge cases

- No notifications: empty state, no featured card, "Marcar lidas" disabled.
- Featured critical already read: no featured card; it stays in its day section.
- Filter with zero items: empty-state text, pills still shown.
- A notification older than 6 days goes to "Mais antigos".
- Count in a pill is the number of items in that group among the loaded 30.

## Calls made after the builder check (Claude's, João may override)

- Severity badge always shows (it derives from `kind`); "Nova" only while unread.
- Featured card shows under "Todas" and "Alertas" (never under "Metas"). Pill counts are
  taken before the featured item leaves the day list, so they add up to the loaded items.
- App: one shared `['notifications']` query (TanStack Query key, same as web), refetch
  every 60 s while the app is in the foreground and on pull-to-refresh; the Início bell
  and the screen read the same cache.
- Web bell dropdown also gets "Marcar lidas", so the badge can be cleared without opening
  `/avisos`.
- Web Push click: with no open tab it opens `/avisos` (today `/`); an open tab is only
  focused, as today.
- App destinations: Planejamento is the `/planning` stack route (back returns to Avisos);
  Consultor and Metas are their tabs; "Ver no consultor" opens the Consultor plainly.

## Approaches considered

1. **Own screen on web and app, logic in core (chosen).** Full layout room, parity, no API
   change.
2. Bigger web dropdown + app screen: cheaper, but cramped and web/app diverge.
3. Store severity/destination in the DB: migration with no gain today since everything
   derives from `kind`.

## Left to the builder

- Exact icons and colors (follow the app/web tokens and the Stitch screen; dark theme is
  the default).
- Component split inside each app.
