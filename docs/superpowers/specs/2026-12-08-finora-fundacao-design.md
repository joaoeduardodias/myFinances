# FINORA parte 1 — Fundação

Parte 1 do programa (`2026-12-08-finora-programa-design.md`). Prepara o terreno para todas as outras: o que web e app nativo compartilham, o tema FINORA nos dois, a casca de navegação, e o app Expo funcionando com login.

## Por quê

O João quer o design do FINORA no web e num app React Native com paridade total. As partes 2 a 9 só fazem sentido se cada tela puder ser escrita duas vezes sem duplicar lógica, dados e tema. A Fundação não entrega tela nova de negócio; entrega o chão.

## Objetivos

1. Um pacote compartilhado com o que não é tela: cliente da API, funções de cada rota com seus tipos, chaves das consultas do TanStack Query, formatação (dinheiro, datas, período) e os tokens do tema.
2. Tokens FINORA claro e escuro numa fonte só, consumidos pelo web (variáveis CSS do Tailwind/shadcn) e pelo app (NativeWind).
3. Web com o visual FINORA: fontes Plus Jakarta Sans + Inter, cores novas em todas as telas existentes, barra lateral reorganizada nas 5 seções, e no celular a barra inferior de 5 abas.
4. `apps/mobile` em Expo: login, cadastro, renovação de sessão, as 5 abas, seletor de tema e sair. O Início mostra, provisoriamente, o saldo das contas pelo endpoint atual, para provar o pacote compartilhado de ponta a ponta.
5. A API aceita sessão do app nativo sem cookie, sem enfraquecer a do web.

## Não-objetivos

- Telas novas de negócio (Início novo, Extrato novo, Metas, Consultor em tela própria): partes 2 em diante.
- Deploy, build de loja, push no celular, biometria.
- Reescrever o layout interno das páginas do web: elas só herdam cores e fontes; o redesenho de cada uma vem na sua parte.

## Anti-objetivos (falhou mesmo funcionando se…)

- Alguma tela do web fica ilegível ou com contraste ruim em qualquer dos dois temas.
- A sessão do web perde a proteção atual (refresh token em cookie `httpOnly`, `SameSite=Strict`, checagem de `Origin`).
- O app nativo guarda o refresh token fora do cofre do aparelho.
- A lógica de uma chamada à API passa a existir em dois lugares.
- Testes do web que passavam deixam de passar sem ser por uma mudança de texto pedida aqui.

## Abordagens consideradas

Decidido no programa: web Vite separado + app Expo + núcleo compartilhado (caminho A, escolha do João). Rejeitados o app universal Expo e a migração gradual.

Para os tokens, três jeitos de manter claro/escuro em sincronia entre web e app:
- **Fonte em TypeScript, CSS gerado (escolhido, chamada minha):** um objeto TS com os papéis (fundo, cartão, tinta…) para cada tema; um script gera o bloco de variáveis CSS do web, e o arquivo gerado é versionado. Um teste falha se o CSS commitado divergir do TS.
- CSS como fonte e o app lendo CSS: o NativeWind não lê variáveis de um arquivo CSS do web de forma confiável.
- Duas cópias à mão: diverge na primeira mudança.

## O que muda

### Pacote `@myfinances/core` (novo, `packages/core`)

- `http/`: o cliente da API sai de `apps/web/src/http/api.ts` e ganha pontos de injeção: URL base, onde ler/gravar o access token, como renovar a sessão e o que fazer quando ela morre. O web injeta cookie de sessão + `localStorage`/cookie atual; o app injeta o cofre e o corpo da resposta.
- Funções por rota e seus tipos: tudo que hoje está em `apps/web/src/http/*.ts` (advisor, analysis, cards, connections, dashboard, limits, notifications, payslips, push, recurrences, transactions, auth) passa para o pacote, com os testes que já existem.
- Chaves de consulta e hooks de leitura que não dependem de DOM.
- `format.ts`, `money.ts`, `period.ts`, `sort.ts` e `get-api-error-message.ts` saem de `apps/web/src/lib` com seus testes.
- Fica no web o que depende de navegador: cookies, push do navegador, `zod-resolver`, componentes.
- Sem dependência de React Native nem de DOM no pacote; `ky` serve aos dois.

### Pacote `@myfinances/tokens` (novo, `packages/tokens`)

- Papéis e valores do canvas "FINORA tema escuro" e do design system do Stitch:

| Papel | Claro | Escuro |
|---|---|---|
| fundo | #FAF8FF | #0E1626 |
| cartão | #FFFFFF | #162033 |
| inset (chips, campos, bolha da IA) | #F2F3FF | #1D2940 |
| elevado (folhas, menus) | #FFFFFF | #26334D |
| tinta | #131B2E | #E7ECF5 |
| tinta 2 | #3E4943 | #B4BFD1 |
| apagado | #68726B | #8F9CB0 |
| ação (texto/ícone) | #047857 | #4CC79A |
| botão principal / texto dele | #047857 / #FFFFFF | #3DBE8F / #04261A |
| gradiente IA | #065F46 → #0C857A | #064E3B → #0F766E |
| entrada | #05875F | #4CC79A |
| saída | #DC2626 | #FF8A80 |
| atenção | #B36205 | #F2B856 |
| Open Finance | #2563EB | #7AA7FF |
| borda fina | rgba(15,23,42,0.06) | rgba(226,232,240,0.08) |
| borda de campo | #849A8B | #536A99 |

Valores ajustados para passar nos testes de contraste (`packages/tokens/src/themes.test.ts`); a origem de cada ajuste está comentada em `packages/tokens/src/themes.ts`.

- Fundos tingidos de entrada/saída/atenção/Open Finance: a cor a 12–14%.
- Raios (8/12/16/24/pílula), espaçamentos (4/8/16/24/32, margem 20), tipografia (Plus Jakarta Sans para títulos, corpo e valores; Inter para rótulos e números pequenos; escala do design system: 36/30/26/20/17/16/14/13 e rótulos 14/12/11).
- As cores de categoria que o web já usa (`income`, `essential`, `avoidable`, `emergency`, `debt`, `unclassified`, `chart-1..5`) ganham valores dos dois temas no mesmo objeto, escolhidos para passar 3:1 contra o cartão.
- Saídas: objeto TS (app), CSS gerado `tokens.css` com `:root` e `.dark` nos nomes de variável que o web já usa (`--background`, `--card`, `--primary`…), e um preset do Tailwind para o NativeWind.

### API

- Login e cadastro com `client: "mobile"` no corpo devolvem o refresh token no corpo e não setam cookie. Sem o campo, comportamento atual.
- Rotas novas `POST /mobile/sessions/refresh` e `POST /mobile/sessions/logout` que leem o refresh token do corpo. Não passam por `assertTrustedOrigin` (não há credencial automática do navegador a forjar), mas usam a mesma rotação, detecção de reuso e revogação das rotas do web.
- Rate limit igual ao das rotas de sessão atuais.

### Web

- `index.css` importa `tokens.css` gerado; as fontes passam a Plus Jakarta Sans + Inter.
- Navegação: Início, Extrato (hoje "Transações"; a rota `/transacoes` fica), Consultor, Metas, Perfil. Abaixo, num grupo "Mais": Análise, Limites, Cartões, Recorrentes, Holerites, Conexões (chamada minha: as telas sem desenho no FINORA ficam acessíveis sem disputar as 5 seções).
- Consultor e Metas ganham rotas (`/consultor`, `/metas`) que, por enquanto, mostram o chat e as metas do consultor que já existem como componentes; Perfil (`/perfil`) mostra o seletor de tema e sair. Nada novo de negócio.
- Abaixo de 768 px, a barra lateral some e aparece a barra inferior de 5 abas com o Consultor em destaque no centro; "Mais" fica dentro de Perfil.
- O seletor de tema atual continua, agora em Perfil e no menu do usuário.

### App `apps/mobile` (novo)

- Expo com Expo Router, NativeWind com o preset de `@myfinances/tokens`, fontes por `expo-font`, TanStack Query e `@myfinances/core`.
- Telas: login, cadastro, abas Início/Extrato/Consultor/Metas/Perfil.
  - Início: saldo de cada conta pelo endpoint atual do painel (prova de ponta a ponta).
  - Extrato, Consultor, Metas: estado vazio dizendo em qual parte a tela chega. É andaime de desenvolvimento, não vai para ninguém.
  - Perfil: tema (Escuro/Claro/Sistema, escuro por padrão, guardado no aparelho) e sair.
- Refresh token em `expo-secure-store`; access token só em memória. Renovação única compartilhada entre requisições paralelas, como no web.
- URL da API em `EXPO_PUBLIC_API_URL` (IP do PC na rede local em dev); `.env.example` do mobile documenta isso.

## Critérios de aceitação

- `pnpm test`, `pnpm lint` e `pnpm build` passam na raiz, incluindo os pacotes novos e o mobile (typecheck).
- Testes do web que passavam continuam passando; os que verificam "Transações" na navegação mudam só esse texto.
- Teste de sincronia: `tokens.css` commitado igual ao gerado do TS.
- Testes de contraste: cada par texto/fundo dos tokens atinge 4,5:1 (texto) ou 3:1 (ícones e cores de categoria) nos dois temas.
- API: testes de rota para login/cadastro mobile, refresh e logout mobile (sucesso, token inválido, token reutilizado revoga a sessão, sem token, usuário inexistente) e teste de integração do ciclo completo em Postgres real; as rotas do web continuam com os testes atuais.
- Mobile: testes com `jest-expo` + Testing Library para login (sucesso, erro de credencial, campos inválidos), renovação de sessão e troca de tema.
- No celular, na mesma rede do PC: login, Início com saldos, troca de tema e sair funcionam (verificação manual do João).

## Riscos

- Expo + pnpm em monorepo: o Metro pode exigir `node-linker=hoisted` ou configuração de `watchFolders`. Resolver sem afetar o web e a API; registrar a escolha no CLAUDE.md.
- NativeWind e Tailwind 4: o web está em Tailwind 4. O preset do NativeWind pode exigir outra versão do Tailwind no mobile; o pacote de tokens não deve depender de nenhuma das duas.
- A API escuta em `0.0.0.0` (já é assim); o firewall do Windows/WSL pode bloquear o celular. Documentar em `apps/mobile/README` ou no CLAUDE.md.

## Fica para o construtor

- Nomes internos de arquivos e módulos dentro dos pacotes.
- Versões exatas de Expo, Expo Router e NativeWind (as estáveis mais novas compatíveis entre si).
- Como o web injeta o armazenamento no cliente compartilhado, desde que o comportamento atual da sessão não mude.
