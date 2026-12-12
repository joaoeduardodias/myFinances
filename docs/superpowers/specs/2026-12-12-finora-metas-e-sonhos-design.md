# FINORA parte 6 — Metas e Sonhos

Parte 6 do programa (`2026-12-08-finora-programa-design.md`). Telas do Stitch: "Metas Financeiras & Sonhos" (fb148f3b), "Criar Nova Meta & Simulação IA" (e7a5ebdc), "Detalhe da Meta" (84b56850) e "Modal Aporte Extra" (f0aea584).

## Por quê

O João quer juntar dinheiro para objetivos (viagem, reserva, carro) e ver quanto falta, quando chega e quanto guardar por mês. Hoje o app só tem as metas do consultor (teto de categoria e % de sobra), que não guardam valor nem prazo. A aba Metas do app é um placeholder e a página `/metas` da web só repete as metas do consultor.

## Decisões do João (12/12/2026)

1. **De onde vem o valor guardado:** as duas formas. A meta pode ser **ligada** a uma ou mais fontes da Pluggy (investimento ou conta); sem ligação, ela é **à mão**, alimentada por aportes e resgates registrados.
2. **Uma fonte serve a uma meta só**; uma meta pode ter várias fontes.
3. **Regras** (só avisam; a conexão não move dinheiro): **lembrete de aporte** e **meta concluída**. "Fora do ritmo" ficou de fora.
4. Caminho de construção: módulo próprio de metas, com tabelas novas, separado das metas do consultor.

## Decisões minhas (o João pode mudar)

### Dados

5. **Meta:** nome, categoria, valor-alvo, prazo (mês/ano, opcional), aporte mensal planejado, taxa de rendimento ao ano (opcional), modo (`MANUAL` ou `LINKED`), situação (`ACTIVE`, `PAUSED`, `COMPLETED`, `ARCHIVED`), data de conclusão.
6. **Categorias fixas:** Viagens & Lazer, Reserva, Bens & Veículo, Investimentos, Outros. Cada uma tem ícone e cor próprios.
7. **Fonte:** liga a meta a um investimento (`Investment`) ou a uma conta do tipo banco (`Account` `BANK`). Unicidade por investimento e por conta garante a decisão 2. Só investimentos `ACTIVE` e contas de banco podem ser escolhidos. Como as caixinhas do Nubank chegam todas com o mesmo nome, a escolha mostra saldo, aplicado, taxa ("100% do CDI") e vencimento para diferenciar.
8. **Aporte à mão:** data (até hoje), valor, tipo (aporte ou resgate) e observação opcional. O resgate não pode passar do guardado.
9. **Retrato mensal** (só meta ligada): o guardado do mês, regravado a cada sincronização. A curva começa no mês em que a meta foi ligada; não há passado.

### Cálculo (por regra, sem IA, no pacote `core`)

10. **Guardado:** na meta ligada, a soma dos saldos das fontes; na à mão, aportes − resgates.
11. **Rendimento na meta ligada:** quando todas as fontes são investimentos com valor aplicado conhecido, mostra "aportes próprios" (soma do aplicado) e "rendimentos" (saldo − aplicado). Senão, só o guardado.
12. **Projeção:** juros compostos mensais pela taxa da meta (ao ano → ao mês, mesma conversão da parte 5); sem taxa, sem juros. Duas contas:
    - fixando o aporte: mês em que o guardado alcança o alvo (limite de 600 meses; acima disso, "não chega nesse ritmo");
    - fixando o prazo: aporte mensal necessário para chegar no mês escolhido.
13. **Ritmo:** "no ritmo" quando a chegada projetada é até o prazo; "precisa de ajuste" quando passa; "sem prazo" quando não há prazo.
14. **Sobra livre:** sobra típica (a mesma `medianSurplusCents` do "Posso comprar?", 6 meses fechados, só o salário) menos a soma dos aportes planejados das metas ativas. Sem renda configurada ou sem histórico, não há sobra livre e os itens que dependem dela não aparecem.
15. **Viabilidade na criação:** "Esse aporte usa X% da sua sobra livre", sem nota ou score.
16. **Cenários** (no detalhe): A, o ritmo atual; B, o aporte para chegar no prazo (só com prazo e quando difere de A); C, A mais toda a sobra livre (só quando ela é positiva). Cada um mostra aporte, chegada, meses restantes e juros projetados. "Usar este" grava o aporte planejado.
17. **Sugestão na lista** ("Otimização de aporte"): aparece quando há sobra livre positiva e alguma meta ativa precisa de ajuste. Ela sugere somar a essa meta o menor valor entre o que falta para chegar no prazo e a sobra livre. Se mais de uma precisa, a sugestão vai para a de prazo mais próximo. "Aplicar" grava o novo aporte planejado.

### Ciclo de vida

18. **Criar:** nome, categoria, valor-alvo, prazo, taxa e simulador (fixar aporte ou fixar data). Escolher ligar a fontes ou ser à mão. Na meta à mão, "Quanto você já tem?" vira o primeiro aporte, com a data de hoje.
19. **Editar** ("Ajustar meta"): todos os campos e as fontes. Trocar de modo pede confirmação. Uma meta à mão que passa a ligada mantém os aportes guardados, mas eles deixam de contar enquanto ela estiver ligada.
20. **Concluir:** quando o guardado alcança o alvo, a meta ativa vira `COMPLETED` sozinha (ao registrar aporte ou na sincronização) e sai o aviso da regra. Ela continua concluída mesmo se o guardado cair depois.
21. **Pausar** (sai do lembrete, da sobra livre e da sugestão), **retomar**, **arquivar** e **excluir**. Excluir pede confirmação e apaga os aportes e retratos dela; as fontes voltam a ficar livres.
22. **Fonte que sumiu:** se um investimento some da Pluggy, a ligação cai junto. Quando uma meta ligada fica sem nenhuma fonte, ela mostra "As fontes desta meta saíram da Pluggy. Ligue de novo." e não conclui nem entra no lembrete. Na renovação de conta, `mergeRenewedAccounts` passa as ligações da conta antiga para a nova, como já faz com os recorrentes. Investimento não tem esse repasse: o id muda e os nomes são iguais, então não há como casar com segurança.

### Regras (avisos)

23. **Lembrete de aporte:** sai em `check-alerts` uma vez por mês (`dedupeKey` `goal-reminder:YYYY-MM`), na primeira verificação do mês em que já houver crédito vinculado ao recorrente de salário (o de maior valor, como no "descontado em folha"). É um aviso só, com cada meta à mão ativa e seu aporte planejado, por exemplo "Viagem R$ 950, Reserva R$ 500". Sem meta à mão ativa com aporte planejado, não sai. O "salário de maior valor" reaproveita a escolha que `lib/finance/payroll.ts` já faz; aporte planejado zero é permitido e deixa a meta fora do lembrete.
24. **Meta concluída:** um aviso por meta (`dedupeKey` `goal-completed:<id>`): "Você chegou lá: <nome>".
25. Os dois entram como novos `NotificationKind` e usam o mesmo envio de push dos outros avisos.

### Telas (web e app, paridade)

26. **Lista** (web `/metas`, aba Metas do app): cabeçalho com total guardado, alvo somado, % geral, aporte mensal somado e contagem por ritmo; sugestão (17); filtros Todas, Curto prazo (até 1 ano), Médio (1 a 3), Longo (mais de 3), Concluídas, Arquivadas. Meta sem prazo fica só em Todas. Cada cartão mostra ícone, categoria, nome, guardado, alvo, %, barra, aporte planejado, prazo, ritmo e de onde vem o dinheiro ("à mão" ou o nome das fontes). Concluída aparece riscada, com o mês. Botão "Nova meta".
27. **Criar** (web `/metas/nova`, app em pilha): as três etapas do Stitch numa página: definição, valores e fontes, simulador.
28. **Detalhe** (web `/metas/:id`, app em pilha): cabeçalho com guardado/alvo, %, faltam, meses, aportes próprios × rendimentos (11); botões "Aporte extra" e "Ajustar meta"; curva com "Histórico" (retratos ou aportes) e "Projeção"; cenários (16); histórico (aportes à mão, ou retratos mensais na ligada); pausar, arquivar e excluir.
29. **Aporte extra:** numa meta à mão, folha (app) ou diálogo (web) que registra aporte ou resgate e mostra o antes e depois: % e chegada. Numa meta ligada, a mesma folha só simula "e se eu colocar R$ X", sem gravar, e explica que o saldo vem da Pluggy. Atalhos de valor: a sobra livre e o que falta para o prazo, quando existirem.
30. **Início:** volta o card "Metas em andamento" (a parte 2 deixou para esta parte), com as 3 metas ativas de prazo mais próximo (sem prazo por último), % e barra, levando à aba Metas. O olho esconde os valores dele. Sem metas, o card não aparece.
31. **Metas do consultor** saem de `/metas`; continuam na tela do Consultor, onde já aparecem.
32. Toda tabela da web segue com ordenação por coluna, se houver tabela (histórico de aportes).

## Fora (limites do programa)

- Pix, "transferir para a meta", "resgate antecipado ou transferência", "Débito automático" e "aporte no dia do salário" que debita: a conexão só lê.
- Arredondamento, micro-sobras e recibo pelo WhatsApp: fora até haver o número.
- Radar de passagens e câmbio, "destino visualizado" com foto, "Score IA", "% de precisão", "Simular na IA": a IA não entra nos números.
- Rascunho de meta.
- Consultor usar as metas: fica para depois.
- Aviso "fora do ritmo" (o João não escolheu).
