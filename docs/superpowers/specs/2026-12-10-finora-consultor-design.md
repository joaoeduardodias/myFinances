# FINORA parte 3 — Consultor em tela própria

Parte 3 do programa (`2026-12-08-finora-programa-design.md`), depois de Início e Extrato (`2026-12-09-finora-inicio-e-extrato-design.md`). Tela do Stitch: "Consultor Financeiro IA" (fdcad930).

## Por quê

Hoje o chat do consultor vive no card do Início (web) e a aba Consultor do app nativo é provisória. O João quer uma tela própria, nos dois, com a pergunta que mais pesa no dia a dia: "posso comprar isso?".

## Objetivos

1. Tela Consultor no web (`/advisor`, que já existe) e no app nativo (substitui a aba provisória), com paridade: perfil, simulação de compra, sugestões de pergunta e chat.
2. Simulação de compra que responde **quanto sobra no mês** e **comprar agora × esperar**, com números calculados por regra.
3. "Salvar alerta": avisa uma vez quando der para comprar.
4. "Seguir conselho": registra a decisão; "comprei" em carnê/boleto cria o recorrente de empréstimo.
5. Perfil com família e dependentes, usado no contexto do Gemini.

## Não-objetivos

- Peso da parcela na renda e veredito (sim/não) — o João escolheu ver só a sobra e os cenários.
- Tom das respostas, objetivo principal e meses de reserva no perfil.
- Interpretar "posso comprar…" escrito no chat ou no WhatsApp: a simulação nasce do formulário.
- Juros: o valor informado é o total da compra; a parcela é total ÷ parcelas.
- Metas e sonhos (parte 6).

## Anti-objetivos (falhou mesmo funcionando se…)

- Algum número da simulação sai do Gemini.
- A simulação ou o comentário gastam cota sem o João pedir (abrir a tela não chama a IA).
- "Comprei" no cartão cria recorrente (a parcela já vem na fatura pela Pluggy; contaria em dobro).
- O aviso de "já dá para comprar" chega mais de uma vez para a mesma simulação.
- "Quanto posso gastar", "A pagar" e a sobra mensal mudam de significado.
- Regra de cálculo duplicada no web e no app em vez de na API.

## Decisões (com o João)

1. **Cálculo por regra, IA só comenta.** A API calcula; o Gemini escreve um comentário curto sobre os números já calculados. Sem cota ou com falha, a simulação aparece sem o comentário.
2. **Quanto sobra no mês:** o "Quanto posso gastar" atual (projeção até o próximo recebimento) antes e depois da compra — menos a parcela, ou o total à vista; e a sobra típica do mês (mediana) antes e depois da parcela.
3. **Esperar:** meses até juntar o valor à vista com a **mediana da sobra dos últimos 6 meses fechados** (mesma base dos limites), arredondado para cima, e o mês em que daria para comprar. Mediana ≤ 0: "não dá para juntar com a sobra atual". Meses sem os gastos da conta da renda (antes de `historyStartMonth`) ficam fora da mediana.
4. **Salvar alerta:** a simulação fica ativa; a cada avaliação de alarmes (sync), se o "Quanto posso gastar" ≥ valor à vista, cria uma notificação (push, como os alarmes de limite) com `dedupeKey` `purchase:<id>` e encerra o alerta.
5. **Seguir conselho:** registra "comprei" ou "vou esperar".
   - "Vou esperar" liga o alerta.
   - "Comprei" à vista/Pix: só registra.
   - "Comprei" no cartão: só registra.
   - "Comprei" em carnê/boleto/crediário: cria recorrente confirmado do tipo empréstimo com N parcelas, valor da parcela, dia do primeiro vencimento e conta opcional (regras de empréstimo atuais: cada vínculo desconta uma).
6. **Perfil:** só dependentes (número, vazio = não informado), editado pelo "Ajustar"; entra no prompt do consultor ("Família: N dependentes").
7. **Sugestões de pergunta:** montadas por regra com os dados do mês (ex.: categoria acima do limite, sobra do mês, próximo recebimento), no máximo 4; tocar manda a pergunta ao chat. Uma sugestão fixa "Posso comprar…?" abre o formulário.
8. **Chat:** o mesmo de hoje (conversa de 7 dias, metas propostas); no web sai do card do Início para a tela, e o card do Início leva à tela.

## Dados

- `User.dependents Int?`
- `PurchaseSimulation`: `id`, `userId`, `description`, `totalCents`, `installments` (1 = à vista), `paymentMethod` (`CASH` | `CARD` | `BOOKLET`), `firstDueDate` (só carnê), `decision` (`PENDING` | `BOUGHT` | `WAITING`), `alertActive`, `alertedAt`, `recurrenceId?`, `comment?`, `createdAt`. Os números não são guardados: recalculam ao abrir (os dados mudam a cada sync).

## API

- `POST /advisor/simulations` — valida (Zod), calcula e grava; não chama a IA.
- `POST /advisor/simulations/:id/comment` — pede o comentário ao Gemini (conta em `ADVISOR_DAILY_CALLS`).
- `GET /advisor/simulations` — últimas, com os números recalculados.
- `PATCH /advisor/simulations/:id/decision` — `BOUGHT` | `WAITING`; carnê cria o recorrente na mesma transação.
- `PATCH /advisor/simulations/:id/alert` — liga ou desliga o alerta (`{ active }`).
- `GET /advisor/suggestions`; `GET /advisor` ganha `profile`; `PATCH /advisor/profile` (dependentes).
- Toda rota confere o dono da simulação.

Cálculo puro em `lib/advisor/purchase.ts` (`simulatePurchase`), sobre a projeção e a sobra mensal que já existem.

## Testes

- Unitários de `simulatePurchase`: à vista, parcelado, mediana zero/negativa, meses sem dados, arredondamento.
- Integração (Postgres): criar/decidir com recorrente de carnê, cartão sem recorrente, isolamento entre usuários, alerta uma vez só.
- Gemini sempre mockado (sem chamadas reais).
- Web e app: formulário com erros por campo, resultado, decisão, alerta, perfil, sugestões; olho de valores não se aplica aqui (só Início e Extrato).
