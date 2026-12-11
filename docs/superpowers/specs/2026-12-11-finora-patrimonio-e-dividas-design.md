# FINORA parte 5 — Patrimônio e dívidas

Parte 5 do programa (`2026-12-08-finora-programa-design.md`). Tela do Stitch: "Planejamento Financeiro & Gestão de Dívidas" (030ae6cc), aba "Central de Dívidas". A aba "Orçamento & Fluxo" é da parte 7.

## Por quê

O João vê contas, cartões e recorrentes, mas não vê o que tem aplicado nem quanto deve no total. A Pluggy entrega os dois pelo Meu Pluggy, e o app hoje ignora.

## O que a Pluggy entrega (conferido em 11/12/2026, leitura só GET nas 4 conexões)

- Todo item do Meu Pluggy lista os produtos `INVESTMENTS` e `LOANS`.
- **Investimentos:** 8 CDBs (7 `ACTIVE`, 1 `TOTAL_WITHDRAWAL`) numa conexão. Campos confiáveis: `name`, `type`/`subtype`, `issuer`, `balance`, `amountOriginal`, `rate` + `rateType` ("100" + "CDI"), `dueDate`, `status`. Rentabilidade (`lastMonthRate`, `annualRate`) vem nula.
- **Empréstimos:** 14 contratos em duas conexões. Sempre vêm `payments.contractOutstandingBalance` (saldo devedor), `CET` (fração ao ano), `dueDate` (fim do contrato), `productName`, `type`, `installmentPeriodicity`, `contractDate`, `contractAmount`.
  - A contagem de parcelas mistura unidades: `contractRemainingNumber` em `typeContractRemaining` (MONTH, DAY) e `totalNumberOfInstallments` em `typeNumberOfInstallments` (MONTH, YEAR, DAY). Ex.: "55 restantes / 6 no total". Só vale quando as duas unidades são MONTH.
  - `nextInstallmentAmount` vem 0 no habitacional mensal (PRICE, 300 de 360 meses).
  - `CHEQUE_ESPECIAL` vem com "saldo devedor" igual ao limite contratado, não ao valor usado.
  - 11 contratos "Credito Pessoal" do Nubank e 1 "PRE/ANTECIPAÇÃO" da Caixa têm parcelas anuais em 1º de agosto (cara de antecipação do saque-aniversário do FGTS; a Pluggy não diz isso).

## Decisões (minhas, com o "pode ir seguindo" do João; ele pode mudar)

1. **Guardar** investimentos e empréstimos em tabelas próprias, atualizadas a cada sincronização da conexão. Item que some da Pluggy é apagado, menos com lista vazia (pode ser falha), como nas transações. Falha nesses dois endpoints não derruba a sincronização: o resto segue e o erro vai para o log.
2. **Revogar** mantém, **excluir dados** apaga (cascata pela conexão), como as contas.
3. **Investimentos:** só `ACTIVE` aparece e entra no total. Cada um mostra nome, emissor, saldo, aplicado, taxa ("100% do CDI") e vencimento.
4. **Cheque especial fica fora** da central: o número é limite, e o uso já aparece como saldo negativo da conta. Vale para os tipos `CHEQUE_ESPECIAL` e `CONTA_GARANTIDA`, descartados na sincronização.
5. **Parcela mensal** de um contrato da Pluggy: `nextInstallmentAmount` quando a periodicidade é `MONTHLY` e o valor é positivo; senão, se é `MONTHLY`, amortização `PRICE`, CET e meses restantes conhecidos, a parcela PRICE calculada; senão, nenhuma ("Sem parcela mensal"). Contrato sem parcela mensal fica fora do comprometimento mensal e do simulador. Nada é rotulado "FGTS".
6. **Parcelas pagas/total** só quando as duas contagens são em meses.
7. **Empréstimos lançados à mão** (recorrente do tipo empréstimo, não quitado) entram na central com a etiqueta "Lançado à mão": parcela, faltam N, fim previsto e saldo estimado = parcela × N ("estimado", sem juros). Sem N informado, saldo desconhecido (fica fora do total). Não há como saber se um deles é o mesmo contrato de um da Pluggy; se o João lançar à mão um que a Pluggy já traz, aparece duas vezes.
8. **Resumo:** dívida total (soma dos saldos), comprometimento mensal (soma das parcelas mensais) e custo médio ponderado pelo saldo, dos contratos com CET, ao ano e ao mês.
9. **Simulador de quitação**, por regra, sem IA: escolhe um contrato com parcela mensal e um extra por mês; juros ao mês vêm do CET (editáveis; obrigatórios no lançado à mão). Saldo inicial: o da Pluggy, ou no lançado à mão o valor presente das parcelas que faltam a essa taxa. Mostra "Pagando normal" e "Com R$ X a mais": fim (mês/ano), juros pagos, juros economizados e meses a menos. Parcela que não cobre os juros: aviso, sem resultado. Limite de 600 meses.
10. **Tela:** web `/patrimonio` ("Patrimônio e dívidas", na barra lateral), app pelo Perfil, como Conexões. Seções: Investimentos, Dívidas (resumo + contratos), Simulador.
11. **Início não muda:** o patrimônio do Início continua contas + Carteira − faturas (decisão anterior do João). Somar investimentos ali fica para ele decidir.

## Fora

- "Simular com IA", "Aplicar", "Iniciar plano": o app não move dinheiro e a IA não entra nos números.
- Cartão parcelado como dívida (a fatura já está nas faturas).
- Rentabilidade dos investimentos (a Pluggy não manda).
- Consultor usar investimentos e dívidas: fica para depois.
