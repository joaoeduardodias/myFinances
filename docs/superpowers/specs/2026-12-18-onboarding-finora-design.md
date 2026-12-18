# Onboarding FINORA (Stitch) and rename to FINORA

Date: 2026-12-18. Status: approved by João on 2026-12-18. After approval, the "Filhos ou dependentes" counter of screen 3 was added (missed in the first read of the screens).

## Intent

João wants the onboarding of the web and the native app to follow the six
Stitch screens (`docs/design/stitch/screens/`), questions included, and the
product to be called FINORA everywhere a person reads its name. The current
onboarding bothers him mostly by its look; he accepted the design's questions
as they are, with one condition: the advisor must keep the advice style
(direct or educational).

## Goals

- Onboarding with the design's flow and questions, on web and app, with the
  same layout, mascot ("Fino") and copy.
- Reserve target, diagnosis and advisor fed by the new answers.
- Advice style kept, editable outside the onboarding.
- The name a person sees is FINORA.

## Non-goals

- Renaming internal identifiers (`@myfinances/*` packages, storage keys,
  webhook header, Expo `slug`/`scheme`, database names). Changing storage
  keys would sign people out and reset preferences for no visible gain.
- Deleting the old answers or the `dependents` table. They stay in the
  database, unused by the new flow.
- A light-only theme. The design is light only; the app keeps both themes.

## Anti-goals

- Losing the advice style already saved (the current save path nulls every
  answer outside the visible steps: see Constraints).
- Text unreadable in the dark theme (the mascot JPEG has a white background).

## Approaches considered

1. **Replace the questions in the existing engine (chosen).** `core`
   `onboardingSteps` becomes the design's four steps, `user_profiles` gains
   nullable columns (additive migration), reserve target and advisor read the
   new columns, web and app screens are rebuilt in the design's layout.
2. A separate new onboarding (table, route, screens), retiring the old one
   later. Rejected: a second way of doing the same thing and duplicated logic
   until the cleanup.
3. Map the design's answers onto the old columns (freelance → self-employed,
   "ajudo pais" → a parent dependent, and so on), without a migration.
   Rejected: answers don't fit (activities are many, income type is one; the
   typed income has no column), so the data would mean something else than
   what the person answered.

## Flow

```
logged out:  Welcome (Fino) ── "Começar agora" ──▶ Criar conta
                            └─ "Já tenho uma conta" ─▶ Entrar
after sign-up (and from Perfil / Início card / Consultor "Ajustar"):
 1/4 Renda → 2/4 Atividades → 3/4 Família → 4/4 Prioridade → Diagnóstico
 Diagnóstico: "Conectar banco agora" → Conexões (opens Pluggy) | "Ir para o painel e conectar depois" → Início
```

- Welcome (screen 0) becomes the first screen for logged-out people: web
  public route (replaces `/login` as the unauthenticated landing; `/login`
  and `/register` keep working), app `(auth)` initial route.
- Steps show "N de 4", a progress bar and a back arrow; "Continuar" is enabled
  once the step is answered. No per-step skip (João's choice, following the
  design): the back arrow on step 1 leaves the onboarding, and the Início card
  keeps "Agora não" (`dismissedAt`) for whoever wants to postpone. This
  replaces the old "5 etapas puláveis" rule in CLAUDE.md. The step query parameter that "Ajustar" uses
  (`?etapa=2` / `?step=2`) now points to Família, which is step 3: update the
  links.

## Questions and data

New nullable columns in `user_profiles` (additive migration, generated with
`prisma migrate diff` and applied with `db:migrate:deploy`, per CLAUDE.md):

| Step | Field | Type | Options |
|---|---|---|---|
| 1 Renda | `monthlyIncomeCents` | int, optional | typed "R$ … /mês" |
| 1 Renda | `incomeRange` | enum | `UP_TO_3500`, `FROM_3500_TO_7500`, `FROM_7500_TO_15000`, `ABOVE_15000` |
| 2 Atividades | `activities` | enum[] | `FREELANCE`, `INVESTMENTS`, `RENTALS`, `OWN_BUSINESS`; "Não, apenas minha renda principal" = empty list, exclusive with the others |
| 3 Família | `household` | enum | `ALONE`, `PARTNER_SHARED_BILLS`, `SUPPORTS_FAMILY` |
| 3 Família | `dependentsCount` | int 0–20 | "Filhos ou dependentes" counter (− n +), starts at 0 |
| 4 Prioridade | `mainPriority` | enum | `GET_OUT_OF_DEBT`, `EMERGENCY_RESERVE`, `INVEST`, `DREAM_OR_TRIP` |

- Typing the income selects the matching range; picking a range alone is
  valid. Step 1 is answered when there is a range.
- Step 2 needs an explicit answer: "none" is stored as `[]` with a marker
  that the step was answered (`activities` null = not answered).
- Labels are the design's copy, in `OPTION_LABEL` (core).
- Old columns (`incomeType`, `maritalStatus`, `billSplit`, support fields,
  `mainGoal`, `mainGoalDeadline`, `worry`) and the `dependents` table are kept
  but no longer read or written by the onboarding.
- **Save path:** the new steps have no branching, so `clearHiddenAnswers`
  goes away. A save writes only the fields it receives (new onboarding fields
  and `adviceStyle`); `adviceStyle` and the old columns are never nulled by an
  onboarding save. Regression test required.

## Reserve target (rule, no AI)

Months, from the new answers only:

- Base 6 (`DEFAULT`).
- 12 (`VARIABLE_INCOME`) when activities include `FREELANCE` or `OWN_BUSINESS`.
- +1 per dependent in `dependentsCount` (`DEPENDENTS`), as today.
- +1 (`SUPPORTS_FAMILY`, new reason) when household is `SUPPORTS_FAMILY`.
- Cap 12. Unanswered → 6.

The public-servant/retired 3 months disappear, because the design doesn't ask
for the job type. The old `dependents` table no longer counts; the counter
replaces it.

Reserve in reais (João's choice "b"): months × median essential spending of
the last 6 closed months when there is data. Without it: months × typed income
(or, with only a range, its midpoint; above 15.000 uses 15.000), labelled
"estimativa". Planning and the report keep using months × essential, as today.

## Diagnosis screen

Shows the design's three figures: "Renda mensal mapeada" (typed income, or
the range label), "Reserva ideal (família)" (above) and "Foco principal" (the
priority label). Opening it marks the onboarding as completed (`completedAt`).
"Conectar banco agora" goes to Conexões and opens the Pluggy widget, the same
as the existing "add connection" action.

## Advisor

- `profileLines` (Gemini context) sends the new answers plus `adviceStyle`;
  old answers stop being sent.
- Advice style moves to the Consultor screen (web `/consultor`, app Consultor
  tab): a "Direto / Didático" choice next to the profile chips, saved through
  the existing profile update. Its current value is kept.
- Profile chips show the new answers. "Ajustar" opens the Família step.
- The Gemini notice stays visible in the onboarding (one line on step 1),
  because the answers go to the advisor.

## Visual

- Layout, spacing, copy and mascot follow the screens. Colors come from our
  tokens (light and dark), not from the design's hard-coded palette (its
  primary `#047857` is already our light primary). Text uses the existing
  font tokens.
- Mascot: the JPEG from the screens, extracted once to an asset of each app,
  shown inside a light circle so its white background reads on the dark theme.
- Icons: web uses lucide (already used), app uses the existing icon set; pick
  the closest match to each Material Symbol in the design.

## Rename

Visible name becomes FINORA: web `<title>`, `site.webmanifest` name and
short_name, the web `Logo` component, the default push notification title in
`sw.js`, the API docs title, and the app's display `name` in `app.json` (the
launcher label, today "mobile").

## Tests

- Core: steps, form mapping (income typed ↔ range),
  labels, the "none" activity being exclusive.
- API: reserve target rule (each branch), reserve in reais with and without
  essential data, profile save/load with the new fields (integration, real
  Postgres; a step save keeps `adviceStyle` and old columns), Gemini profile lines.
- Web and app: each step renders and saves, Continuar disabled until answered,
  diagnosis figures, Conectar banco navigation, advice style on Consultor,
  Welcome buttons.
- Update `CLAUDE.md` (onboarding rule and reserve rule changed).

## Left to the builder

Component breakdown, icon choices, exact Tailwind classes, the copy for
reasons in the reserve text, and the asset format of the mascot.
