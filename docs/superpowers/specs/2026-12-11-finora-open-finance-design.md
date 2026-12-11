# FINORA parte 4 — Open Finance

Parte 4 do programa (`2026-12-08-finora-programa-design.md`), depois do Consultor (`2026-12-10-finora-consultor-design.md`). Telas do Stitch: "Conexões Bancárias Open Finance" (61068dec), "Conectar Nova Instituição" (f5937f69), "Inserção de Credenciais Seguras" (1a0c01f0, só moldura), "Gerenciamento de Consentimento" (e5837a3a) e "Sincronização Concluída" (e9abc74d).

## Por quê

A web tem uma tela de Conexões simples (listar, sincronizar, remover, adicionar pelo widget ou colando o `itemId`) e o app nativo não tem nenhuma: no celular não dá para ligar um banco, renovar a autorização ou ver o erro de uma conexão. O programa pede paridade e o visual do FINORA. Faltam também duas ações do desenho: renovar a autorização sem criar outra conexão e cortar o acesso sem perder o histórico.

## Objetivos

1. Tela Conexões no visual FINORA na web (`/conexoes`) e no app (rota nova, aberta pelo Perfil e pelo aviso "Uma conexão precisa de atenção" do Início).
2. **Renovar autorização:** reabre o widget da Pluggy sobre o mesmo item (modo de atualização) e sincroniza depois; a conexão, as contas e o histórico continuam os mesmos.
3. **Revogar acesso:** apaga o item na Pluggy e mantém tudo o que já foi importado; a conexão fica "Acesso revogado" e não sincroniza mais.
4. **Excluir dados:** o "Remover" de hoje (apaga contas, transações, faturas e recorrentes dessas contas) e, se o acesso ainda não foi revogado, revoga antes.
5. **Sincronização concluída:** depois de adicionar ou renovar, um painel com as contas da conexão e os saldos, quantas transações vieram e as últimas cinco, com "Ver no Extrato" e "Conectar outro banco".
6. Cada conexão mostra as contas dela com saldo (cartão com fatura e limite), status, vencimento da autorização com dias restantes, última sincronização e último erro.

## Não-objetivos

- Permissões por tipo de dado, escopos, "Histórico de acessos/logs da Pluggy", expurgo na Pluggy: o Meu Pluggy decide o que é compartilhado e a Pluggy não oferece esses dados.
- Grade de bancos e busca de instituição: com o Meu Pluggy o banco é escolhido dentro dele. Há um botão só, no card "Conectar banco": "Conectar com Meu Pluggy" (o rótulo que já existia).
- Investimentos e empréstimos da Pluggy (parte 5).
- Diagnóstico por IA na tela de sucesso, selos e textos de marketing do desenho ("AES-256", "BACEN", "99% de acerto").

## Anti-objetivos

- O app pedir ou mostrar senha de banco (só o widget da Pluggy faz isso).
- Revogar apagar histórico, ou Excluir deixar o acesso aberto na Pluggy sem avisar.
- Renovar criar uma segunda conexão do mesmo banco.
- Uma conexão revogada voltar a sincronizar (abrir o app, "Sincronizar tudo", webhook).
- Abrir a tela chamar a IA.

## Abordagens consideradas

- **Escolhida — estado "revogada" na própria conexão.** `status = 'REVOKED'`, sem migration; quem sincroniza pula as revogadas. Simples e a tela já lê `status`.
- Coluna `revokedAt`: guarda a data, mas exige migration e não muda nada que o João veja.
- Revogar = Excluir (um botão só): mais simples, mas perde o histórico, que é o motivo de existir revogar.

## Decisões

Decisões tomadas por mim (o João pediu para seguir sem perguntas); ele pode corrigir.

1. **Revogar:** `POST /connections/:id/revoke`. Chama `DELETE /items/:id` da Pluggy (404 conta como já revogado); falha de rede ou 5xx da Pluggy → 502 com mensagem em português e nada muda. Sucesso: `status = 'REVOKED'`, `lastError = null`. Revogar de novo é 204 sem chamar a Pluggy.
2. **Revogada não sincroniza:** `syncConnection` recusa (erro de conflito 409 "Esta conexão foi revogada" na rota), `POST /sync` pula, o webhook ignora. O resto do app (Extrato, Início, Análise) segue usando os dados dela.
3. **Excluir:** `DELETE /connections/:id` revoga primeiro se ainda não foi (mesma regra do item 1: se a Pluggy falhar, 502 e nada é apagado) e depois apaga como hoje.
4. **Renovar:** `POST /connections/connect-token` aceita `{ connectionId }` opcional; com ele, a API confere que a conexão é do usuário e não está revogada e pede à Pluggy um token de atualização (`itemId` no corpo do `/connect_token`). O cliente abre o widget com `updateItem` e, no sucesso, chama `POST /connections/:id/sync`. Revogada não renova: o caminho é conectar de novo (o histórico passa para as contas novas pela regra de item renovado que já existe).
5. **Contas na listagem:** `GET /connections` devolve `accounts` de cada conexão (`id`, `name`, `type`, `balanceCents`, `creditLimitCents`). O total do resumo (saldos das contas e faturas dos cartões) é calculado no core.
6. **Sincronização concluída:** sem endpoint novo; usa a conexão (contas) e `GET /transactions` filtrado pelas contas dela nos últimos 12 meses (o `total` é "N transações importadas", as cinco primeiras linhas são os últimos lançamentos). Na web é um diálogo; no app, uma folha (bottom sheet).
7. **Rótulos:** `REVOKED` → "Acesso revogado". Autorização: "Vence em N dias (dd/mm/aaaa)", em destaque com menos de 30 dias (regra atual); vencida → "Autorização vencida". Status, rótulos e dias restantes ficam no core para web e app.
8. **App:** widget via `react-native-pluggy-connect` 1.8 sobre `react-native-webview` 14 (versão do `expo install` para o SDK 58); o bundle Android do Metro foi gerado com ele. Renovar precisa do item no widget: `POST /connections/connect-token` com `connectionId` devolve também `itemId`.
9. **Colar `itemId`** continua, na seção "Outra forma de conectar" do card de conectar (visível, sem recolher), na web e no app.
10. **Transparência:** bloco recolhível com o que é verdade: só leitura, nunca move dinheiro, a senha fica com a Pluggy/banco, revogar a qualquer momento corta o acesso e mantém o histórico, excluir apaga tudo daqui.

## Para quem constrói

- Confirmações: Revogar e Excluir pedem confirmação com o efeito escrito ("o histórico fica" × "apaga contas, transações, faturas e recorrentes").
- Depois de revogar, excluir, renovar ou sincronizar, invalidar as mesmas chaves que a tela atual invalida (`connections`, `accounts`, `transactions`, `cards`, `dashboard`, e `notifications` no sync).
- Testes de integração (Postgres) para revogar e excluir com isolamento entre usuários; a Pluggy fica mockada no cliente (fronteira externa).
