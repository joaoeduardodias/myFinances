# FINORA — "Sobra do mês" on the Início (web + app)

Date: 2026-12-21. Status: approved in conversation (short design).

## Intent

João wants to open the Início and see how much is left this month: what he has, minus
what he still owes this month. It replaces both the current net worth card
(accounts + Wallet − card bills) and the "Quanto posso gastar" card on the Início.

## Behaviour

- **Sobra do mês** = bank accounts + Wallet + investments − open card bills − confirmed
  outgoing recurrences **not yet paid in the current month** (month status `DUE` or
  `LATE` within the current calendar month, America/Sao_Paulo).
- Recurrences cover both loans (kind `LOAN`) and monthly bills (kind `MONTHLY`).
- Excluded from "falta pagar", by the rules the app already applies:
  - recurrences on a credit card (already in the bill);
  - payroll deductions (already deducted from the salary);
  - paid off (`PAID_OFF` or zero remaining installments);
  - kind "fora da Pluggy" (e.g. meal voucher).
- Expected income does **not** add (Claude's call, accepted): salary not yet received is
  not counted, so the number never shows money that does not exist yet.
- Pluggy loan contracts are not used: they carry no "paid this month" signal and overlap
  with recurrences (the house financing exists in both). A loan counts only through its
  recurrence.
- Investments use the same balance as the emergency reserve (`loadSavedCents`).

## Screen

```
┌ Sobra do mês ─────────────────── 👁 ┐
│ R$ 3.210,00                          │
│ Tem      contas e Carteira  R$ 4.100 │
│          investimentos      R$ 2.500 │
│ Falta    faturas            R$ 1.890 │
│          contas do mês (4)  R$ 1.500 │
└──────────────────────────────────────┘
```

- Same card on web and app, in the place of the net worth card.
- The eye (hide values) hides the total and the breakdown.
- The "Quanto posso gastar" card leaves the Início only. The alarm, "Posso comprar?",
  Planejamento, "A pagar", recurrence detail and advisor keep using the projection to the
  next income (that rule stays).

## Approaches

- **Chosen:** the API computes it from the month status recurrences already have
  (`monthStatus` / `toRecurrenceView`), plus account and investment balances; clients
  only render.
- Rejected: reuse the projection (it ends at the next income, not at month end); compute
  in the clients (the rule would be written twice).

## Tests

- API (unit on the pure calculation + route): with and without investments; recurrence
  paid, due and late; each exclusion; month boundary (last day vs first day).
- Web and app: card with breakdown, eye closed, "Quanto posso gastar" no longer on the
  Início.

## Out of scope

- Debt balances in the number (João: only what is due this month).
- Changing alarms, purchase simulation or Planejamento.
- Reclassifying "Financiamento Casa" (already counts as a monthly bill).
