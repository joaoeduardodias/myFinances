# FINORA — programa de redesenho (web + app nativo)

O projeto **FINORA** no Stitch (`projects/7226820323407295258`, 20 telas mobile e o design system "Emerald Intelligence") é o design do myFinances. O pedido do João: tudo o que está nas telas passa a existir no app real, no web e num app React Native com as mesmas funções (paridade total). O tema escuro foi desenhado à parte no canvas "FINORA tema escuro" (claude.ai/artifact/RKt8sb26NHPKg4uEgCUiN5).

Este documento é o mapa: decisões que valem para todas as partes, a ordem das partes e o inventário das telas. Cada parte tem a própria spec, aprovada antes de construir.

## Decisões que valem para todas as partes

- **Arquitetura (escolha do João, caminho A):** o web continua em Vite + React + Tailwind; nasce `apps/mobile` em Expo (React Native). O que não é tela fica num pacote compartilhado (cliente da API, tipos, consultas, formatação, tokens). As telas são escritas duas vezes. Rejeitados: app universal Expo (web fraco em tabelas e tela larga, testes do web refeitos) e migração gradual para Expo (dois webs convivendo).
- **Paridade:** o app nativo faz tudo o que o web faz, inclusive holerite, recorrentes, limites e conexões (decisão do João). Cada spec entrega a função nos dois.
- **Sem deploy por enquanto (decisão do João):** a API segue no PC; o celular a alcança na mesma rede pelo IP local. Fora de casa o app não funciona até o deploy.
- **Tema:** escuro por padrão com seletor Escuro/Claro/Sistema continua valendo; o claro é o do Stitch e o escuro é o do canvas.
- **Tela larga:** no web, a navegação inferior de 5 abas vira barra lateral, e o Início segue ocupando a largura toda (decisões anteriores mantidas).
- **WhatsApp fora:** a Central WhatsApp e tudo que depende dela (áudio, arredondamento, recibo no bot, filtro "WhatsApp") ficam fora até haver o número (pedido do João). O lançamento por WhatsApp que já existe continua.

## Limites do design que não viram funcionalidade como estão

- **Tela de senha do banco** (Inserção de Credenciais): o app nunca coleta senha bancária; isso é do widget Pluggy Connect, que já é usado. A tela vale só como moldura visual em volta do widget.
- **Escolher banco no app** (Conectar Nova Instituição): com o Meu Pluggy a escolha acontece dentro do Meu Pluggy. A grade de bancos vira, no máximo, atalho para abrir o widget.
- **Aporte, Pix, arredondamento, "transferir para a meta", "cancelar cobrança":** a conexão é só leitura. O app registra e acompanha; não move dinheiro.
- **Plano Pro, assinatura, renovação anual:** uso pessoal; não há cobrança. O card vira métricas do próprio uso, ou sai.
- **Biometria e PIN:** só no app nativo (desbloqueio local), a decidir na parte 8.
- Itens que dependem de dados que a Pluggy talvez não entregue pelo Meu Pluggy (investimentos, empréstimos com saldo devedor e juros, validade e escopos do consentimento) são verificados na spec da parte correspondente antes de prometer a tela.

## Ordem das partes

1. **Fundação** — pacote compartilhado, tokens claro/escuro, casca de navegação no web, `apps/mobile` com login e 5 abas. Spec: `2026-12-08-finora-fundacao-design.md`.
2. **Início e Extrato** — Início novo (patrimônio, contas conectadas, consultor, fluxo, a pagar, metas, olho de esconder valores), Extrato unificado (filtros por banco e origem, revisão, conciliação, período livre, exportação).
3. **Consultor em tela própria** — perfil (família, dependentes, tom), simulação de compra, sugestões, chat.
4. **Open Finance** — conexões, consentimento e renovação, revogar, sincronização concluída.
5. **Patrimônio e dívidas** — investimentos e empréstimos da Pluggy, central de dívidas, simulador de quitação.
6. **Metas e Sonhos** — criar com simulador, detalhe, aportes registrados, cenários, regras.
7. **Planejamento e Relatórios** — tetos por categoria (os limites atuais), nota de saúde, 50/30/20, relatório do mês.
8. **Avisos, Perfil e boas-vindas** — central de notificações, perfil e preferências, onboarding.
9. **Telas sem desenho no FINORA** — cartões, holerites, recorrentes no visual novo e no celular.

## Inventário das telas (Stitch)

Telas e o que mostram, para as specs de cada parte. Os ids são das telas no projeto do Stitch.

| Tela | Id | Parte |
|---|---|---|
| Início - Dashboard Financeiro IA | 275bc73d | 2 |
| Dashboard Principal - Contas Open Finance Integradas | 3c7ed7e9 | 2 (versão final do Início) |
| Extrato & Gestão de Transações | 01969861 | 2 |
| Extrato Expandido por Banco Conectado | e76c03f1 | 2 (juntar com a anterior) |
| Modal de Reconciliação Inteligente | 0ac59125 | 2 |
| Consultor Financeiro IA | fdcad930 | 3 |
| Conexões Bancárias Open Finance | 61068dec | 4 |
| Conectar Nova Instituição | f5937f69 | 4 |
| Inserção de Credenciais Seguras | 1a0c01f0 | 4 (só moldura) |
| Gerenciamento de Consentimento | e5837a3a | 4 |
| Sincronização Concluída | e9abc74d | 4 |
| Planejamento Financeiro & Gestão de Dívidas | 030ae6cc | 5 e 7 |
| Metas Financeiras & Sonhos | fb148f3b | 6 |
| Criar Nova Meta & Simulação IA | e7a5ebdc | 6 |
| Detalhe da Meta | 84b56850 | 6 |
| Modal Aporte Extra | f0aea584 | 6 |
| Relatórios & Inteligência Financeira | 12cf89bb | 7 |
| Central de Notificações IA | 91f48546 | 8 |
| Perfil & Configurações | e9592458 | 8 |
| Onboarding Inteligente & Diagnóstico IA | b2bff1bb | 8 |
| Central WhatsApp & Lançamento Inteligente | 4a14212a | fora |
