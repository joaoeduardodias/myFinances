# FINORA parte 8a — Onboarding: conhecer o usuário

Primeira metade da parte 8 do programa (`2026-12-08-finora-programa-design.md`). A central de avisos no app, o Perfil com preferências e a decisão sobre biometria/PIN ficam na parte 8b, numa spec própria. Tela do Stitch: "Onboarding Inteligente & Diagnóstico IA" (b2bff1bb, etapa 2 de 5 desenhada).

## Por quê

O João quer que o app o conheça melhor e use isso. Hoje o consultor sabe só o número de dependentes (`User.dependents`), e o planejamento trata todo mundo igual: a parte "Reserva" da nota mede contra 6 meses de essencial para qualquer pessoa. A Pluggy já mostra renda, recorrentes, dívidas e saldos. O que ela não mostra é a vida em volta dos números: como a renda chega, quem depende do usuário, quem ele ajuda, o que ele quer e como prefere ser orientado.

## Decisões do João (17/12/2026)

1. **Quem usa as respostas:** o consultor e o planejamento.
2. **Mais acesso ao Gemini:** as respostas vão ao consultor, inclusive as de texto livre. Isso muda a regra do `packPrompt` ("nenhum texto do usuário") e também os não-objetivos da parte 3 (tom, objetivo principal e meses de reserva no perfil).
3. **Conteúdo e regra aprovados como propostos:** 5 etapas com ramificação, diagnóstico no fim, "Refazer perguntas" e reserva-alvo pela forma de renda e pelos dependentes (itens 9 a 13).
4. **Caminho de construção:** perfil com campos tipados no banco e o fluxo das perguntas como função pura no `core`. A web e o app usam a mesma lógica (abordagem A, abaixo).

## Abordagens consideradas

- **A. Campos tipados e fluxo no `core` (escolhida).** Cada resposta tem coluna e tipo, e os dependentes têm tabela própria. Uma função pura decide quais perguntas aparecem a partir das respostas. A regra da reserva lê campos validados. Custo: pergunta nova pede migration.
- **B. Respostas em JSON (pergunta → resposta).** Pergunta nova sem migration, mas a regra da reserva e o prompt leriam dados sem forma garantida, e renomear uma pergunta perderia respostas.
- **C. Gemini conduzindo a conversa.** É a mais "viva", mas cada resposta gasta cota (cerca de 20 chamadas por dia no grátis, divididas com o WhatsApp), as perguntas mudam a cada vez e a reserva-alvo teria de ser extraída de texto. Contraria "números por regra, IA só comenta".

## Objetivos

- Onboarding em 5 etapas, na web e no app, com perguntas que mudam conforme as respostas e "Pular por enquanto" em cada etapa.
- Respostas guardadas etapa a etapa: sair no meio não perde nada.
- Diagnóstico no fim, por regra: o que o app passou a considerar.
- Consultor (resumo, chat, comentário do "Posso comprar?" e pergunta pelo WhatsApp) com o perfil no contexto e o estilo escolhido.
- Reserva-alvo pessoal na nota do Relatório e no Planejamento.

## Não-objetivos

- Perguntar o que a Pluggy já mostra (salário, saldos, dívidas, recorrentes).
- Chamar o Gemini durante o onboarding ou no diagnóstico.
- Gerar de novo o resumo do consultor só porque o perfil mudou (segue a regra de 1x/dia depois de transação nova).
- Central de avisos, preferências e biometria (parte 8b).

## Anti-objetivos

- Onboarding que trava o uso do app: tudo é pulável, e o app funciona igual sem perfil (reserva-alvo de 6 meses, consultor sem bloco de perfil).
- Resposta que o usuário não vê nem pode mudar: todas reaparecem preenchidas em "Refazer perguntas".

## As perguntas (fluxo)

Barra "Etapa X de 5" e balão do consultor no topo de cada etapa, como no Stitch. Botões "Continuar" e "Pular por enquanto". O texto de cada pergunta e cada opção ficam no `core`.

5. **Etapa 1 — Você e sua renda**
   - "Como você ganha dinheiro hoje?": CLT, Servidor público, Autônomo ou freelancer, Empresário, Aposentado ou pensionista, Outro.
   - Só para Autônomo, Empresário e Outro: "Sua renda muda muito de um mês para o outro?" (sim/não). Para os demais, o valor fica nulo.
6. **Etapa 2 — Família**
   - "Estado civil": Solteiro(a), Casado(a) ou união estável, Namorando.
   - Só para Casado(a)/união: "Como vocês dividem as contas da casa?": Meio a meio, Proporcional à renda, Eu pago a maior parte, A outra pessoa paga a maior parte, Cada um paga o seu.
   - "Alguém depende de você?": contador de 0 a 20. Para cada dependente: nome (opcional), parentesco (Filho(a), Pai ou mãe, Outro), ano de nascimento (opcional; a tela mostra a idade) e custo mensal aproximado (opcional).
7. **Etapa 3 — Compromissos fora de casa**
   - "Você ajuda alguém que não mora com você todo mês?" (sim/não).
   - Se sim: para quem (texto curto), quanto por mês e como paga (Pelo banco, Em dinheiro).
   - Se paga **pelo banco**: link "Marcar como recorrente" que leva aos Recorrentes, onde o João vincula a transação (nada é criado sozinho). Em **dinheiro**, nada é criado: o saque já vira transferência para a Carteira.
8. **Etapa 4 — Sonhos**
   - "Se pudesse resolver um único objetivo financeiro hoje, qual seria?" (texto livre, até 280 caracteres) e prazo (mês/ano, opcional).
   - A oferta de virar meta fica no diagnóstico (item 13), depois que o objetivo já foi salvo: um botão aqui tiraria o usuário do onboarding no meio da etapa.
9. **Etapa 5 — Como quer ser orientado**
   - Estilo: "Direto e estratégico" ou "Educativo e cauteloso", com as frases do Stitch.
   - "O que mais te preocupa com dinheiro hoje?" (texto livre, até 500 caracteres, opcional).

Perto de cada campo de texto livre, um aviso fixo: "Esta resposta vai para o Gemini (Google) quando o consultor responder. No plano grátis, o Google pode usá-la para melhorar os produtos dele."

## Regras

10. **Reserva-alvo em meses de essencial** (função pura na API, usada pela nota e pelo Planejamento):
    - base pela renda: Servidor público e Aposentado → 3; CLT → 6; Autônomo e Empresário → 12; Outro → 6;
    - renda que muda muito (sim) → 12, qualquer que seja a forma;
    - mais 1 por dependente, com teto de 12;
    - sem resposta na etapa 1 → 6 (o comportamento de hoje), mais os dependentes se houver.
11. **Parte "Reserva" da nota:** a pontuação vai de 0 a 25, linear entre 0 e a reserva-alvo (hoje fixa em 6). O texto do alvo passa a ser "N meses do essencial guardados", e o relatório devolve `reserveTargetMonths`.
12. **Planejamento:** um cartão "Reserva de emergência" com guardado, alvo (meses × mediana do essencial, a mesma da nota) e quanto falta. Sem gasto essencial em 6 meses, o cartão mostra o motivo, como a nota.
13. **Diagnóstico** (fim da etapa 5, por regra): reserva-alvo e o porquê ("12 meses: renda variável e 2 dependentes"), quanto já está guardado contra ela, custo somado dos dependentes informados, o botão "Criar meta com seu objetivo" (só com objetivo preenchido; abre a criação de meta da parte 6 com nome e prazo preenchidos, e a meta só nasce ao salvar lá) e a frase "O consultor passa a considerar suas respostas". Botão "Ir para o Início". Chegar ao diagnóstico grava `completedAt`, mesmo que todas as etapas tenham sido puladas: o cartão do Início some e as respostas continuam no Perfil.
14. **Prompt do consultor:** um bloco "Perfil:" no `packPrompt`, só com o que foi respondido: forma de renda e se varia, estado civil e divisão das contas, cada dependente (nome, parentesco, idade, custo), ajuda fora de casa, objetivo e prazo, preocupação. Os textos livres vão entre aspas, com o limite de tamanho já validado. O bloco substitui a linha "Família: N dependentes".
15. **Estilo:** o system prompt do resumo, do chat e do comentário de compra ganha uma frase conforme o estilo (direto: frases curtas, riscos e o caminho mais rápido primeiro; educativo: explicar opções sem jargão). Sem estilo escolhido, fica como hoje.

## Onde aparece

16. **Conta nova:** depois do cadastro, abre o onboarding em vez do Início.
17. **Quem já usa e não concluiu:** cartão no Início, "Conte sobre você (2 min)", com "Começar" e "Agora não". "Agora não" esconde o cartão para sempre (guarda a data). O onboarding continua no Perfil.
18. **Perfil:** "Suas respostas" abre o onboarding na etapa 1, com tudo preenchido ("Refazer perguntas").
19. **Consultor:** os chips de perfil mostram dependentes e estilo, e o "Ajustar" abre o onboarding na etapa 2 (substitui a edição só de dependentes).
20. Web: rota `/boas-vindas`. App: rota `onboarding` fora das abas, como `planning`.

## Dados

21. **`UserProfile`** (1:1 com `User`): forma de renda, renda varia (nullable), estado civil, divisão das contas (nullable), ajuda fora de casa (bool, nullable), para quem, valor por mês, como paga, objetivo (texto), prazo do objetivo (`YYYY-MM`), estilo, preocupação (texto), `completedAt`, `dismissedAt`. Todo campo de resposta é nullable: nulo = não respondido.
22. **`Dependent`** (N:1 com `User`): nome (nullable), parentesco, ano de nascimento (nullable), custo mensal em centavos (nullable), ordem. A idade é calculada na leitura, para não envelhecer errado.
23. **Migração do `User.dependents`:** para cada usuário com N > 0, cria N `Dependent` sem nome, parentesco Outro, e depois apaga a coluna. A contagem passa a vir da tabela. O `PATCH /advisor/profile` sai.

## API

24. `GET /profile`: perfil, dependentes e a reserva-alvo calculada (meses e motivo). Sem perfil, devolve tudo nulo e `completedAt: null`.
25. `PATCH /profile`: recebe as respostas de uma etapa (qualquer subconjunto dos campos). Os dependentes, quando vêm, substituem a lista inteira numa transação. Com `complete: true`, grava `completedAt`. Com `dismiss: true`, grava `dismissedAt`. Validação Zod no servidor com os limites do item 6 ao 9. Respostas que a ramificação esconde são gravadas como nulas: por exemplo, ao trocar de Casado para Solteiro, a divisão das contas vira nula.
26. Escopo por usuário em todas as rotas e 401 sem token, como as demais.

## Core

27. `onboardingSteps(answers)`: a lista das 5 etapas com as perguntas visíveis para aquelas respostas. É a mesma função que a API usa para anular as escondidas (item 25), porque as regras ficam em um lugar só.
28. Tipos, cliente (`getProfile`, `updateProfile`), textos das perguntas e opções, texto do motivo da reserva-alvo.

## Testes (o que precisa ficar provado)

- Ramificação: CLT não vê "renda muda?"; Solteiro não vê divisão; "não ajudo" esconde valor e forma; trocar a resposta anula a escondida.
- Reserva-alvo: cada forma de renda; renda variável; dependentes somando até o teto de 12; sem resposta = 6.
- Nota: com alvo 3, ter 3 meses vale 25; com alvo 12, 6 meses vale 12,5 (arredondado como hoje).
- Prompt: perfil vazio não gera bloco; textos livres entre aspas; estilo muda o system prompt. Gemini sempre mockado.
- Migração: usuário com `dependents = 2` fica com 2 dependentes sem nome.
- API: usuário B não lê nem altera o perfil do A; 401; valores fora do limite → 400 com mensagem em pt-BR.
- Web e app: conta nova cai no onboarding; "Pular por enquanto" avança sem gravar a etapa; sair no meio e voltar mantém o preenchido; "Agora não" esconde o cartão; "Criar meta com seu objetivo" abre a meta preenchida; diagnóstico mostra a reserva-alvo.

## Deixado para quem constrói

- Visual de cada etapa seguindo o Stitch e os tokens do FINORA; no app, `KeyboardAvoidingView` nos campos de texto.
- Nomes de enums e colunas, e se os textos das opções vêm de um mapa no `core` (como `holdings-presentation.ts`).
- Ordem das tasks do plano.
