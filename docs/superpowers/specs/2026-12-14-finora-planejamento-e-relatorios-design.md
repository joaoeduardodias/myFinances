# FINORA parte 7 — Planejamento e Relatórios

Parte 7 do programa (`2026-12-08-finora-programa-design.md`). Telas do Stitch: "Planejamento Financeiro & Gestão de Dívidas" (030ae6cc), aba "Orçamento & Fluxo" (a aba "Central de Dívidas" foi a parte 5), e "Relatórios & Inteligência Financeira" (12cf89bb).

## Por quê

Paridade com o FINORA (pedido do João): o que está nas telas passa a existir no web e no app. Hoje o web tem `/limites` e `/analise`, e o app não tem nenhuma das duas. O João vê quanto gastou, mas não tem num lugar só o orçamento do mês contra o que entrou, nem uma leitura de "como estou indo".

## Caminho escolhido (decisão do João)

| Caminho | Como é | Por que não / por que sim |
|---|---|---|
| **A (escolhido)** | "Planejamento" substitui `/limites`; "Relatório do mês" substitui `/analise`. Duas telas no web e duas entradas no Perfil do app. | Reaproveita os cálculos que existem e não cria uma segunda forma de ver os mesmos números. |
| B | Mantém Análise e Limites e cria mais duas telas | Duplica números e telas. |
| C | Uma tela só com abas | Pesada demais no celular. |

## Decisões do João

1. Caminho A (acima).
2. **Nota de saúde** de 0 a 100, por regra, sem IA: quatro partes de até 25 pontos, cada uma linear entre os extremos, e a tela mostra quanto cada parte somou.

| Parte | 25 pontos | 0 ponto |
|---|---|---|
| Sobra (o que sobrou ÷ o que entrou) | ≥ 20% | ≤ 0% |
| Dívidas (parcelas mensais ÷ o que entrou) | ≤ 15% | ≥ 40% |
| Tetos (categorias com teto ativo dentro dele) | todas | nenhuma |
| Reserva (contas + investimentos ÷ essencial médio de 6 meses) | ≥ 6 meses | 0 |

3. O 50/30/20 fica fora da nota, numa seção própria.

## Decisões minhas (o João pode mudar)

### Planejamento (web `/planejamento`, app pelo Perfil)

4. **Rotas:** `/limites` vira `/planejamento` ("Planejamento" na barra lateral, no lugar de "Limites"); o endereço antigo redireciona. No app, um botão "Planejamento" no Perfil, como "Conexões" e "Patrimônio e dívidas".
5. **Mês:** só o mês corrente, porque os tetos não têm histórico de valor. Sem seletor de mês.
6. **Resumo do mês:**
   - **Renda prevista:** soma dos recebimentos do mês pelos recorrentes de entrada confirmados (o mesmo cronograma da projeção), contando os que já chegaram pelo valor que chegou. Sem recorrente de entrada: "Cadastre o salário em Recorrentes" e a margem não aparece.
   - **Orçado:** soma dos tetos ativos mais as parcelas mensais da central de dívidas (as descontadas em folha ficam fora, porque já vêm abatidas do salário).
   - **Margem livre:** renda prevista − orçado. Negativa aparece em vermelho, como "Faltam R$ X".
   - **Barra:** "Dia D de N" do mês e quanto dos tetos já foi gasto (soma dos gastos nas categorias com teto ÷ soma dos tetos).
7. **Tetos por categoria:** a lista atual de `/limites` (proposta pela mediana de 6 meses, revisão, aceitar, mudar e recusar) no visual do Stitch: ícone, gasto / teto, % e barra. A barra fica vermelha a partir de 90% e acima de 100% mostra "Passou R$ X". A categoria em ritmo alto (gasto acima de teto × dias passados ÷ dias do mês, com pelo menos 50% do teto gasto) ganha o aviso "Ritmo alto para o dia D", por regra. As propostas e as recusadas ficam numa seção "Sugestões" abaixo das ativas. Os alarmes que já existem não mudam.
8. **Cronograma:** vem da projeção que já existe e vai até o próximo recebimento (decisão anterior do João), não 30 dias. Mostra os itens do "A pagar" (faturas e recorrentes) e o recebimento no fim, em ordem de data; no web é uma lista, no app uma faixa rolável. Embaixo, "Quanto posso gastar" no lugar do "Saldo projetado".
9. **Diagnóstico** (o cartão "Estratégia recomendada" do Stitch): fica fora. A central de dívidas e o simulador já estão em `/patrimonio`; o Planejamento leva até lá com um link "Ver dívidas".

### Relatório do mês (web `/relatorio`, app pelo Perfil)

10. **Rotas:** `/analise` vira `/relatorio` ("Relatório" na barra lateral, no lugar de "Análise"); o endereço antigo redireciona e preserva `?month=`. No app, um botão "Relatório" no Perfil.
11. **Mês:** seletor com setas pelos 12 meses da janela da análise, abrindo no mês corrente. O mês corrente leva a etiqueta "Parcial" e a nota vem com o aviso "O mês ainda não fechou".
12. **Nota:** calculada para o mês escolhido.
   - **Sobra:** entrada e saída do mês pela Análise (`incomeCents` e o gasto total, como a Análise já soma).
   - **Dívidas:** parcelas mensais de hoje, da central de dívidas, sem as descontadas em folha. A Pluggy não dá histórico, então a parte é a mesma em qualquer mês, com a etiqueta "hoje".
   - **Tetos:** gasto do mês escolhido contra os tetos ativos de hoje (não há histórico de teto); só contam as categorias com teto ativo.
   - **Reserva:** soma dos saldos das contas e da Carteira (sem cartões) mais os investimentos ativos de hoje, ÷ mediana do essencial dos 6 meses fechados. Também é "hoje".
   - **Parte sem dado:** se faltar o dado de uma parte (sem entrada no mês, nenhum teto ativo, nenhum essencial em 6 meses), ela sai e a nota vira proporcional às que restam, com o aviso "Sem tetos ativos" (ou o motivo). Sem nenhuma parte calculável, não há nota.
   - **Rótulo:** ≥ 80 "Boa", 50–79 "Atenção", < 50 "Frágil".
13. **50/30/20** sobre o que entrou no mês:
   - **Necessidades (50):** essencial + dívida + emergência.
   - **Desejos (30):** evitável.
   - **Futuro (20):** investido + o que sobrou (sem negativo), porque sobra parada também é poupança.

   Cada faixa mostra % e o alvo ("teto 50%", "teto 30%", "mínimo 20%"). O que não tem classificação aparece à parte, como "Sem classificação: R$ X", fora das três. Sem entrada no mês, a seção diz "Sem entradas neste mês".
14. **Principais categorias:** as 5 maiores do mês, cada uma com a variação contra o mês anterior ("+12% vs nov", "Estável" quando a variação fica em até 5%, "Nova" quando não houve gasto no mês anterior). "Ver todas" desce para a tabela completa.
15. **Abaixo, a Análise de hoje:** indicadores, gráfico de 12 meses, tabela de categorias (com a folha de transações da categoria), maiores gastos e evitáveis, e o diálogo de essencial/evitável. É o que `/analise` tem, só reorganizado no visual novo.
16. **Consultor:** o cartão de diagnóstico vira o resumo do consultor que já existe (o mesmo do Início), com o link "Conversar no Consultor". Nenhuma chamada nova à IA.
17. **Fora:** PDF, "Compartilhar com consultor" e "Ajustar estratégia do 13º".

### Onde mora cada coisa

18. **API:**
   - `GET /reports/month?month=YYYY-MM` devolve a nota (partes, pontos, motivos), o 50/30/20 e as categorias com o valor do mês anterior. A regra fica numa função pura em `apps/api/src/lib/finance/` (nota e 50/30/20), com teste unitário dos extremos, do meio e das partes sem dado.
   - O resumo do Planejamento entra em `GET /category-limits`, que passa a mandar `plannedIncomeCents`, `debtInstallmentsCents`, `daysElapsed` e `daysInMonth` junto da lista.
   - O cronograma vem do `GET /dashboard`, que já tem `payables` e `nextIncome`.
   - Mês fora da janela → 400, como em `/analysis`.
19. **Core (`packages/core`):** tipos, consultas, rótulos e textos das duas telas (rótulo da nota, texto de variação, ritmo alto), para web e app usarem iguais, como nas partes 5 e 6.
20. **App:** as telas ficam em `apps/mobile/src/planning` e `apps/mobile/src/report`; as rotas de `app/` só reexportam.
21. Toda tabela segue com ordenação por coluna (`SortableHead`) no web; no app as listas vêm em ordem fixa (maior gasto primeiro).

## Fora

- PDF do relatório e compartilhar diagnóstico.
- IA nos números: "Calibrada com hábitos preditivos", "Estratégia do 13º", "Simular com IA", "Aplicar".
- Histórico de tetos e de saldos (a nota usa os de hoje nas partes de dívidas, tetos e reserva).
- Tetos por grupo inventados pelo Stitch ("Família & Educação", "Moradia & Contas Fixas"): continuam por categoria do app.
- Patrimônio do Início com investimentos (segue para o João decidir).
