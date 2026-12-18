# myFinances

Monorepo pnpm + Turborepo: `apps/api` (Fastify + Prisma) e `apps/web` (Vite + React). Uso pessoal.

## Comandos

- `pnpm dev` / `pnpm test` / `pnpm lint` / `pnpm build` na raiz; por app: `pnpm --filter @myfinances/api ...` e `pnpm --filter web ...`.
- Lint e formatação: Biome (`biome.json` na raiz); `pnpm format` aplica. A API fica fora do formatador de propósito (nunca foi formatada; ligar reescreve ~70 arquivos), mas tem lint e a regra contra SQL cru (`config/biome/no-raw-sql.grit`).
- Migration: `pnpm --filter @myfinances/api db:migrate --name <nome>` (sempre com `--name`).
- Integração (Postgres real, usa `.env.e2e`): `pnpm --filter @myfinances/api test:integration`.
- Webhook da Pluggy: `pnpm --filter @myfinances/api pluggy:webhook <https-url>`.
- Cadastrar o número do WhatsApp: `pnpm --filter @myfinances/api whatsapp:link <email> <telefone>`. Estado e pendências da Meta em `docs/whatsapp-setup.md`.
- App nativo (`apps/mobile`, Expo SDK 58): `pnpm --filter mobile dev` e `pnpm --filter mobile test`. Para abrir no celular, copie `.env.example` para `.env` e ponha `EXPO_PUBLIC_API_URL=http://<IP do PC>:3333` (mesmo Wi-Fi); no WSL/Windows libere a porta 3333 (e a 8081 do Metro) no firewall e encaminhe-as ao WSL.
- Mobile, estilo: NativeWind 4 com Tailwind 3 (a web fica no Tailwind 4). O `Link` do expo-router ignora `className` no nativo: use `<Link asChild>` com `Pressable`/`Text` (regra Biome `config/biome/no-classname-on-link.grit`). Nos testes o NativeWind não gera estilo, então cor não se testa pela tela.
- Mobile, Metro: monorepo com `watchFolders`/`nodeModulesPaths` explícitos, sem linker hoisted (`.npmrc` intacto, então `react-native-css-interop`, `babel-preset-expo` e `@babel/plugin-transform-react-jsx` são deps diretas).
- Mobile, código e testes: telas e testes ficam em `apps/mobile/src/`; `app/` só tem rotas que reexportam (todo arquivo em `app/` vira rota). RNTL 14: `render` e `fireEvent` são async.
- Portas: API 3333, web 5173, Postgres 127.0.0.1:5435 (bancos `myfinances` e `myfinances_test`).
- psql no banco de dev: `docker exec myfinances-pg-1 sh -c "psql -U \$POSTGRES_USER -d myfinances"`.
- Testes da API: `resetPrismaMocks` zera também o `$transaction`; teste de código com transação interativa precisa religar `mockImplementation((cb) => cb(prismaMock))`.

## Decisões de produto

- App nativo com paridade total com a web (decisão do João), sem deploy por enquanto: só na mesma rede.
- Meu Pluggy: até 5 conexões, uso pessoal; o item é ligado pelo widget Pluggy Connect travado no conector MeuPluggy (id 200); colar o `itemId` continua como alternativa.
- A Pluggy atualiza a cada 24h; "Sincronizar" só relê, não força atualização.
- Conexões (web `/conexoes`, app pelo Perfil): "Revogar" apaga o item na Pluggy e mantém o histórico (status `REVOKED`, nunca mais sincroniza); "Excluir dados" revoga antes e não apaga nada se a Pluggy falhar; "Renovar autorização" reabre o widget sobre o mesmo item (`updateItem`) e sincroniza. O app usa `react-native-pluggy-connect` (WebView), mockado no `jest.setup`.
- Patrimônio e dívidas (web `/patrimonio`, app pelo Perfil): investimentos e empréstimos da Pluggy regravados a cada sincronização (falha neles não derruba a sincronização; lista vazia não apaga). O Meu Pluggy manda contagem de parcelas em unidades misturadas (só vale em meses) e parcela 0 no habitacional (vira PRICE pelo CET); cheque especial fica fora (o saldo é o limite). Empréstimo lançado à mão entra com saldo estimado (parcela × faltam). Simulador de quitação por regra, sem IA. O patrimônio do Início não soma investimentos (falta decisão do João).
- A projeção vai até o próximo recebimento (decisão do João).
- Recorrente no cartão não entra em "a pagar".
- Saque vira transferência para a Carteira.
- Pagamento de fatura nos dois lados é transferência; no cartão, "PAGAMENTO"/"PAGTO" sem "fatura" também vale.
- Pareamento automático só banco↔banco e banco→cartão; compra no cartão e Carteira nunca (Carteira só pelo saque).
- Marcar transferência à mão funciona como livro caixa: liga a outra perna (valor oposto, outra conta, até 3 dias, sem par, a data mais próxima), mesmo se ela tiver sido desmarcada antes; sem outra perna, marca só a transação.
- Item renovado: a conta antiga passa histórico, recorrentes e dias do cartão para a nova e é apagada.
- Transação que some da Pluggy é apagada, menos com lista vazia (pode ser falha) e no dia do corte (fuso).
- Descartado nunca volta; PATCH de recorrente não muda direção nem chave. Apagar esquece (pode voltar como sugestão).
- Recorrente tem tipo (mensal, empréstimo, fora da Pluggy) e conta opcional e editável: o mesmo recorrente vale para qualquer conta e a conta saiu do único (decisão do João). O João vincula a primeira transação e o app vincula as irmãs: mesmo valor exato, ou mesmo texto do banco com valor a até 25% (Pix genérico não basta), uma por mês, no último ano, ao vincular e a cada sincronização (decisão do João); desvinculada à mão e "Não é" não voltam. A vinculada cumpre o mês inteiro, em qualquer conta, mesmo longe do dia cadastrado, e vem antes da regra. Sem conta, a regra casa só pelo texto igual.
- Empréstimo guarda "faltam N parcelas" e o dia em que foi informado; cada vínculo com data depois desconta uma; zero ou quitado à mão sai da projeção. Fora da Pluggy (ex.: VA de R$ 900 no cartão à parte, 5º dia útil) fica fora da projeção e do consultor e conta como recebido/pago na data (decisão do João). Entrada que não chegou aparece como "não recebido", não "atrasado". Descontado em folha (empréstimo ou saída mensal, ex.: plano de saúde; decisão do João) vincula o crédito do salário numa tabela à parte (o crédito continua do salário e pode valer para vários empréstimos) e fica fora do "A pagar" e do "Sai por mês", porque já vem abatido. Ele sai de um recebimento (o escolhido ou o salário de maior valor), vence na data dele e o crédito é vinculado sozinho a cada sincronização e ao salvar, desde o mês em que foi cadastrado; desvinculado à mão não volta (pedido do João, exceção ao "nada se vincula sozinho").
- N-ésimo dia útil acima do que o mês tem cai no último dia útil.
- Crédito com "salario" na descrição vira recorrente já confirmado com um mês só, um por dia (salário e vale; decisão do João); no dia com dois créditos (vale + 13º) vale o menor.
- O webhook só liga com `PLUGGY_WEBHOOK_SECRET`.
- Leitor de holerite: só o layout da Base Frigosul (feito a partir de um print, sem o PDF original); aceita PDF ou print em PNG (OCR local com tesseract.js, sem IA; a imagem é ampliada 2× porque abaixo de 2000 px o OCR come vírgulas); reconhece só quando as verbas batem com os totais e o líquido fecha, senão fica para lançar à mão. FGTS (tipo 04) fica fora. "Ler de novo" (`POST /payslips/:id/reprocess`) troca linhas lançadas à mão só depois de confirmar.
- Tema escuro por padrão, com seletor (decisão do João).
- Extrato: "Todos" esconde transferência entre contas; ela só aparece no filtro próprio. Inclui o cartão; "Líquido no filtro" soma entradas e saídas, e estorno no cartão é entrada (decisão do João).
- Toda tabela tem ordenação por coluna (`SortableHead`; decisão do João). Tabela paginada no servidor ordena na API, não no cliente.
- Início FINORA: patrimônio = contas + Carteira − faturas; "Quanto posso gastar" fica dentro do fluxo; sem "Saldo hoje"; indicadores e gráfico à esquerda e contas/cartões/"A pagar" à direita em tela larga; salta para o Extrato (decisão do João).
- Fatura vencida e não paga entra em "a pagar" sem limite de dias; recorrente vencido, só até 5 dias (não há registro de pago). Logos oficiais pelo CDN da Pluggy.
- Fluxo do Início (cards do mês + gráfico de 12 meses): créditos/débitos só das contas e Carteira, compras no cartão à parte, sem transferências (decisão do João).
- Extrato: busca livre também casa o valor em reais; CSV até 10.000 linhas (no app, pela folha de compartilhar com `expo-file-system` + `expo-sharing`); rolagem infinita no app.
- Fila de revisão do Extrato (últimos 90 dias), por regra: sugestões, transferência sem par e sem trava, e sem categoria. Escolher categoria na fila usa a mesma confirmação das "iguais".
- Olho (ocultar valores) só no Início e no Extrato, guardado por aparelho; no app os valores ficam ocultos até a preferência ser lida.
- Sync serializado por usuário em memória: vale para uma instância só.
- Lançamento pelo WhatsApp (Cloud API oficial; Gemini grátis aceito pelo João): só o número cadastrado é atendido, com ou sem o 9 depois do DDD.
- Lançamento do WhatsApp fica fora de pareamento e recorrentes até a Pluggy trazer a transação; ela o substitui mantendo a descrição do João.
- Conta ambígua no WhatsApp: o bot pergunta (decisão do João); responder só o banco ("caixa") vale a conta corrente. Poupança só quando a mensagem falar nela; "débito" lista só as contas do banco, sem cartão nem Carteira. "Desfazer" apaga o lançamento; se a Pluggy já o trouxe, volta o texto do banco.
- Análise: crédito com categoria de gasto abate a categoria (estorno, devolução); marca na mão vale para o débito e sobrevive à troca de categoria; Dívidas e Investimentos fora de essencial/evitável (decisão do João).
- Renomear ou mudar a categoria só chega às outras quando são iguais (texto do banco, valor e conta) e o João confirma; nada se aplica sozinho às parecidas nem às próximas; as regras por texto foram apagadas (decisão do João). "Salvar como recorrente" confirma até recorrente descartado (decisão do João).
- Emergência é só marca manual da transação (decisão do João), grupo próprio na Análise e fora de 'Dava pra evitar'; descrição editada trava contra o sync.
- Limites e alarmes são regra, sem IA: proposta pela mediana de 6 meses, alarme de categoria uma vez por limiar no mês, de "Quanto posso gastar" só de novo depois de voltar ao positivo; Outros fica sem limite.
- Planejamento (web `/planejamento` no lugar de `/limites`, app pelo Perfil): margem = renda prevista − tetos − parcelas fora da folha; ritmo alto por regra; cronograma até o próximo recebimento.
- Relatório do mês (web `/relatorio` no lugar de `/analise`, app pelo Perfil; decisão do João): nota em 4 partes de 25, com dívidas e reserva pelos números de hoje; parte sem dado sai e a nota fica proporcional; 50/30/20 com emergência e dívida em necessidades e futuro = sobra; sem PDF.
- Consultor: resumo pelo Gemini no máximo 1x/dia depois de transação nova (abrir o app não chama a IA); WhatsApp com "?" no fim vai direto ao consultor; cota do consultor em ADVISOR_DAILY_CALLS, o resto fica para os lançamentos. O chat fica na tela Consultor (web `/consultor` e aba do app; o card do Início só resume e leva até ela) e guarda a conversa por 7 dias (decisão do João); o WhatsApp não usa essa conversa. Metas do consultor só nascem do clique do João e são separadas dos limites (a revisão de limites não mexe nelas); o acompanhamento é por regra. Salário da Caixa de set/2025 a set/2026 foi lançado à mão pelo holerite: antes de a conta da renda ter dados da Pluggy, o consultor recebe os meses sem sobra nem essencial em % (faltam os gastos dela).
- Metas e sonhos (web `/metas`, aba Metas do app; decisão do João): o app só acompanha, nunca move dinheiro. A meta é ligada a uma ou mais fontes da Pluggy (investimento ou conta de banco; o guardado é o saldo delas) ou à mão (aportes e resgates lançados); cada fonte vale para uma meta só. Avisos só de lembrete de aporte (no mês em que o salário cai, metas à mão com aporte) e de meta concluída (uma vez); sem alerta de "fora do ritmo". Sobra livre = sobra típica − aportes das metas ativas. São separadas das metas do consultor.
- "Posso comprar?" do consultor (decisão do João): números por regra, a IA só comenta quando pedida; mostra "Quanto posso gastar" e sobra típica (mediana de 6 meses fechados, só o salário) antes e depois, e em quantos meses juntar à vista; "Salvar alerta" avisa uma vez quando o "Quanto posso gastar" cobre o valor; "Comprei" em carnê/boleto cria recorrente de empréstimo, no cartão e à vista não cria nada (a parcela já vem na fatura).
- Onboarding (web `/boas-vindas`, app `/onboarding`, pelo Perfil e pelo cartão do Início até concluir ou "Agora não"; o cadastro abre nele): 5 etapas puláveis (renda, família, apoio, sonhos, estilo do consultor); as respostas, inclusive os textos livres, vão ao Gemini (decisão do João). Reserva-alvo por regra: 3 meses (servidor/aposentado), 6 (CLT, outro, sem resposta), 12 (renda variável), +1 por dependente, teto 12; vale na nota do relatório e no Planejamento. Ajuda em dinheiro não vira recorrente (sairia do consultor); "Ajustar" do consultor abre a etapa Família.
- `pnpm db:migrate` pede reset do banco de dev (checksum da migration `20261031120000_recurrence_kinds_and_links` mudou depois de aplicada): não resetar; gerar com `prisma migrate diff` e aplicar com `db:migrate:deploy`.
