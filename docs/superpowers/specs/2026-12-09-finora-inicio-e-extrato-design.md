# FINORA parte 2 — Início e Extrato

Parte 2 do programa (`2026-12-08-finora-programa-design.md`), depois da Fundação (`2026-12-08-finora-fundacao-design.md`, entregue). Telas do Stitch: "Dashboard Principal - Contas Open Finance Integradas" (3c7ed7e9, versão final do Início), "Início - Dashboard Financeiro IA" (275bc73d), "Extrato & Gestão de Transações" (01969861), "Extrato Expandido por Banco Conectado" (e76c03f1) e "Modal de Reconciliação Inteligente" (0ac59125).

## Por quê

O João quer o desenho do FINORA no app real, no web e no app nativo, com paridade total. Início e Extrato são as duas telas de uso diário; hoje o web tem as versões antigas e o app nativo tem só um Início provisório (saldos) e um Extrato vazio.

## Objetivos

1. Início novo no web e no app nativo, com o visual FINORA e só dados que o app já tem.
2. Extrato unificado no web e no app nativo: contas, Carteira e cartões juntos, com busca, filtros por banco, tipo de conta, categoria, origem e tipo, período livre, resumo do filtro e exportação em CSV.
3. Fila de revisão no Extrato: o que já pede confirmação do João, por regra, sem IA.
4. Olho de esconder valores no Início e no Extrato, nos dois.
5. No app nativo, o Extrato faz tudo o que a tela de Transações do web faz hoje (editar descrição, categoria, marca de necessidade/emergência, transferência, salvar como recorrente, lançar e apagar lançamento manual).

## Não-objetivos

- Investimentos, dívidas e financiamentos com saldo devedor (parte 5). Os cards de patrimônio do desenho que dependem disso não aparecem.
- Metas no Início (parte 6). O card "Metas em andamento" não aparece.
- Consultor em tela própria (parte 3). No web o chat continua no card do Início (decisão anterior); no app nativo o card mostra o resumo e leva à aba Consultor, que segue provisória até a parte 3.
- Barra de "despesas orçadas" e teto do mês (parte 7, Planejamento).
- Tudo o que depende do WhatsApp: origem "WhatsApp" nos filtros e selos, card "WhatsApp conectado", conciliação WhatsApp × Pluggy (a substituição automática que já existe continua).
- Categorização por IA, "% conciliado por IA", insights gerados no Extrato, cashback, horário da transação (a Pluggy dá só a data).

## Anti-objetivos (falhou mesmo funcionando se…)

- Algum número do Início ou do Extrato muda de significado sem o João saber: "Quanto posso gastar", "A pagar" e o fluxo do mês continuam com as regras atuais.
- Compra no cartão passa a contar duas vezes (compra + pagamento da fatura) em qualquer soma.
- Transferência entre contas volta a aparecer em "Todos".
- O olho deixa algum valor em reais visível na tela que ele cobre.
- Uma regra (fila de revisão, filtros, CSV, totais) passa a existir no web e no app em vez de na API.
- Testes que passavam deixam de passar sem ser por mudança de texto ou de layout pedida aqui (listar no commit).

## Abordagens (decididas com o João)

1. **Extrato no web:** em tela larga, a tabela com ordenação por coluna continua (decisão anterior: toda tabela ordena; ordenação na API), no visual FINORA e com a origem. Abaixo de 768 px e no app nativo, a lista por dia do desenho, com o líquido do dia. Rejeitado: lista em todo lugar com seletor de ordenação (perde a tabela).
2. **Fila de revisão:** rota nova `GET /transactions/review` monta a fila; web e app só mostram. Rejeitado: cada tela juntar rotas existentes (não há consulta de "transferência sem par" e a regra ficaria em dois lugares).
3. **Exportação:** a API gera o CSV com os filtros da tela. Rejeitado: CSV no cliente (a lista é paginada; sairia incompleto).
4. **Cartão no Extrato:** compras no cartão entram no Extrato (hoje ficam só em Cartões), com filtro "Tipo de conta". O pagamento da fatura já é transferência nos dois lados, então "Todos" não conta duas vezes.

## O que muda

### API

**`GET /dashboard`** ganha:
- `netWorthCents`: contas + Carteira − faturas dos cartões (`banks.totalCents − cards.totalCents`). Rótulo "Seu patrimônio"; o detalhe da conta fica no "i".
- `userName` não é necessário se já houver rota de perfil; o builder usa a que existir para a saudação.
- Nada mais muda no cálculo; `availableCents`, `payables`, `flow` seguem como estão.

**`GET /transactions`** (mesma rota, mesma paginação de 50, mesma ordenação na API):
- Passa a incluir contas `CREDIT`.
- Filtros novos: `accountId` aceita vários (repetido na query) para o filtro por banco; `accountType` (`BANK`, `CREDIT`, `WALLET`: Conta, Cartão, Carteira; o schema não separa corrente de poupança e isso não entra aqui, chamada minha); `source` (`PLUGGY`, `MANUAL`; o crédito `SYSTEM` do saque na Carteira conta como `PLUGGY`, porque nasce de uma transação da Pluggy, chamada minha); `q` (busca: descrição sem diferenciar maiúsculas/acentos se o banco permitir sem SQL cru; se `q` for um valor em reais — "42,50", "42.5", "R$ 42" — casa também com o valor absoluto exato).
- Resposta ganha `totals: { incomeCents, expenseCents, netCents }` sobre todo o filtro (não só a página), com a mesma regra do filtro de tipo: transferência fica fora de entradas e saídas. É a soma do que a lista mostra: crédito no cartão (estorno) entra como entrada. Por isso o Líquido do Extrato pode diferir do resultado do mês no Início, que separa o cartão; o rótulo é "Líquido no filtro" (chamada minha).
- `transactionSchema` passa a devolver `necessity`, `recurrenceId`, `installmentNumber`, `totalInstallments` e `descriptionLocked`, para os selos e o detalhe.
- Resposta ganha `days: { date, netCents }[]` para as datas presentes na página, calculado sobre todas as transações daquele dia que passam no filtro (para o cabeçalho do dia não depender de onde a página cortou). Transferências fora do líquido.
- A tela de Cartões continua com as rotas dela.

**`GET /transactions/export`**: mesmos filtros e ordenação de `GET /transactions`, sem paginação, `text/csv; charset=utf-8` com BOM (abre certo no Excel), separador `;`, valores com vírgula decimal, colunas Data, Descrição, Conta, Tipo de conta, Categoria, Origem, Valor, Transferência. Limite de linhas (proposta: 10.000; acima disso 400 com mensagem pedindo um período menor). Nome do arquivo com o período.

**`GET /transactions/review`**: fila do usuário autenticado, sempre dos últimos 90 dias (independe dos filtros do Extrato), até 50 itens por tipo, com contagem total por tipo:
- `recurrences`: recorrentes `SUGGESTED`. Ações: confirmar e descartar, pelas rotas que já existem.
- `transfers`: transações com `isTransfer`, sem par (nem `transferPairId` nem par apontando para ela) e sem `transferLocked`. Ações: "Está certo" (grava pela rota de transferência existente, que trava a marca e tira da fila) e "Não é transferência" (desmarca pela mesma rota).
- `uncategorized`: transações sem categoria, sem `isTransfer`. Ação: escolher categoria pela rota existente, com a mesma confirmação de "iguais" do web.
- Testes por rota: sucesso, 401, isolamento entre usuários (inclusive em `isolation.integration.test.ts`), filtros, totais, CSV.

### `@myfinances/core`

- Tipos e funções das rotas novas e dos campos novos.
- Leitura e escrita dos filtros do Extrato num formato só (objeto ↔ query), usada pelo web (URL) e pelo app (estado da tela).
- Formatação de valor escondido (`R$ •••••`) junto da formatação de dinheiro.

### Início (web e app)

Seções, nesta ordem no celular e no app:
1. **Cabeçalho:** "Bom dia/Boa tarde/Boa noite, <nome>", olho, botão Sincronizar (sincroniza ao abrir e força no botão, como hoje) e a linha de status "N contas conectadas via Pluggy · sincronizado há X" a partir de `GET /connections` (`lastSyncedAt` mais recente). Conexão com erro troca a linha por um aviso que leva a Conexões.
2. **Avisos atuais:** salário não confirmado e cartão sem ciclo, como hoje.
3. **Seu patrimônio:** `netWorthCents`, o resultado do mês (entradas − saídas − cartão do mês corrente, o mesmo do fluxo) como selo "+R$ X este mês", e dois blocos: "Saldo em contas" (com os bancos) e "Cartões" (fatura e limite usado). Investimentos e Dívidas entram na parte 5.
4. **Contas conectadas:** carrossel horizontal, um card por banco (logo, contas, saldo; Carteira junto) e um por cartão (fatura atual, limite). Tocar num banco abre o Extrato filtrado pelas contas dele; num cartão, o Extrato filtrado por ele.
5. **Consultor:** o card do consultor no gradiente FINORA. Web: o chat atual. App: o resumo e "Conversar com o consultor" leva à aba Consultor.
6. **Fluxo do mês:** os indicadores atuais (créditos, débitos, cartão, resultado), "Dias decorridos: d/N" com a barra, e "Quanto posso gastar" com o "/dia até <próximo recebimento>" (mantido do Início atual; decisão do João nesta spec). Abaixo, o gráfico de 12 meses.
7. **Próximos compromissos:** o "A pagar" atual com as mesmas regras, cada item com o selo da data, "em N dias"/"vencida há N dias", e o selo do tipo (Fatura / Recorrente).

Tela larga no web (decisão anterior mantida): à esquerda patrimônio, consultor e fluxo com gráfico; à direita contas, cartões, próximos compromissos e "Quanto posso gastar".

### Extrato (web e app)

- **Topo:** seletor de mês com setas e opção de período livre (de/até), botão Exportar, status da sincronização.
- **Resumo do filtro:** Entradas, Saídas e Líquido de `totals`.
- **Revisão:** card "Para revisar (N)" quando a fila tem itens; abre a fila (folha no celular e no app, diálogo ou painel no web) item a item, com a ação de cada tipo e "Revisar depois".
- **Busca** e **filtros:** chips por banco (contas e Carteira do banco, com o saldo do grupo do painel) e um chip por cartão, como no Início (chamada minha), Tipo de conta, Categoria, Origem (Pluggy / Lançado à mão), Tipo (Entradas / Saídas / Transferências; "Todos" sem transferências, como hoje). No web os filtros ficam na URL, como hoje.
- **Lista:** tela larga do web: tabela com ordenação e coluna de origem. Celular e app: grupos por dia ("Hoje", "Ontem", "05 de novembro") com o líquido do dia, cada item com ícone da categoria, descrição, conta, selos (origem, Recorrente quando vinculada, Transferência, parcela n/N no cartão), valor colorido e categoria. Paginação: web com páginas como hoje; app com rolagem infinita sobre as mesmas páginas.
- **Detalhe (novo nos dois, chamada minha):** hoje o Extrato do web só troca categoria, transferência e apaga manual na linha, e o diálogo com descrição, necessidade/emergência e recorrente vive na Análise, só para gastos. O Extrato ganha um detalhe único (diálogo no web, folha inferior no app) reaproveitando as rotas existentes, com as ações por tipo:
  - Todas: descrição (com a confirmação de "iguais" de hoje).
  - Não transferência: categoria (com "iguais"), salvar como recorrente.
  - Só débito (conta ou cartão): necessidade e emergência, como na Análise.
  - Todas menos compra no cartão: marcar/desmarcar transferência (o pareamento nunca liga compra no cartão).
  - Lançamento manual: apagar, com confirmação.
  As ações rápidas da linha da tabela do web (categoria e transferência) continuam.
- **Lançar à mão:** botão "Novo lançamento" (no app, botão flutuante) com o formulário atual.
- **Exportar:** web baixa o arquivo; app grava num arquivo temporário e abre o compartilhar do sistema.
- Rodapé da lista: "Todas as N transações do período" e "Atualizado via Pluggy há X".

### Olho de esconder valores

- Esconde todo valor em reais do Início e do Extrato (inclusive gráfico: eixo e dicas) e do card de revisão. Não esconde nas outras telas nesta parte.
- Guardado no aparelho (web: `localStorage`; app: o mesmo armazenamento do tema). Começa mostrando.
- Acessível: botão com rótulo "Esconder valores"/"Mostrar valores" e estado pressionado.

### App nativo

- Aba Início e aba Extrato substituem as provisórias.
- Gráfico de 12 meses desenhado com `View`s (barras), sem dependência nova (chamada minha). Se ficar ruim, `react-native-svg` é a alternativa.
- Exportar precisa de `expo-file-system` e `expo-sharing` (pacotes do próprio Expo).
- Puxar para atualizar no Início e no Extrato.

### Documentação

- `CLAUDE.md`: Início no desenho FINORA (ordem das seções, patrimônio = contas + Carteira − faturas, "Quanto posso gastar" dentro do fluxo), Extrato com cartão, fila de revisão por regra, olho.

## Critérios de aceitação

- `pnpm test`, `pnpm lint` e `pnpm build` passam na raiz; testes de integração da API passam.
- API: testes das rotas novas e dos filtros novos (sucesso, entrada inválida, 401, isolamento), totais sobre o filtro inteiro, `days` correto quando o dia cruza páginas, cartão incluído sem contar pagamento de fatura, `q` por texto e por valor, CSV com BOM e formato brasileiro, limite do CSV.
- Detalhe: cada ação aparece só no tipo de transação em que vale.
- Fila: transferência confirmada sai da fila e não volta; recorrente descartado sai; categoria escolhida sai.
- Web: testes de Início e Extrato atualizados para o layout novo sem perder os casos atuais (avisos, erro e tentar de novo, sincronizar, filtros na URL, ordenação, apagar manual com confirmação, transferências fora de "Todos"); testes novos de olho, revisão, busca, exportar.
- App: testes de Início, Extrato (lista por dia, filtros, rolagem infinita, detalhe com as ações), revisão, olho, exportar (compartilhar mockado na fronteira).
- Verificação manual do João no celular e no web, nos dois temas.

## Riscos

- Incluir cartão em `GET /transactions` muda a lista da tela atual do web e qualquer teste que conte linhas; revisar quem mais chama a rota.
- Busca sem acento: se o Prisma não fizer sem SQL cru, a busca fica sem diferenciar maiúsculas e com acento (a regra contra SQL cru vale).
- Totais e `days` são consultas a mais por página; usar `groupBy`/`aggregate` com o mesmo `where` e o índice `[userId, date]`.

## Para o builder decidir

- Componentes e divisão dos arquivos em cada app, nomes das rotas no core.
- Ícone por categoria (mapa simples no app e no web, com padrão para as sem ícone).
- Texto exato dos estados vazios e de erro (em português).
