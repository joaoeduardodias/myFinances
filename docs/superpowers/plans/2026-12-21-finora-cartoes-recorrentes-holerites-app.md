# Cartões, Recorrentes e Holerites no app — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** levar ao app nativo as telas de Cartões, Recorrentes e Holerites do web, com holerite por foto que pede outra quando não dá para ler.

**Architecture:** a API ganha JPEG e o campo `requireRecognized` no envio de holerite. As regras de formulário que hoje moram nos componentes do web vão para `packages/core` e passam a valer no web e no app. O app ganha telas em `apps/mobile/src/{cards,recurring,payslips}/`, com rotas finas em `apps/mobile/app/` e entrada pelo Perfil.

**Tech Stack:** Fastify + sharp + tesseract.js (API), Zod 4 e ky (`packages/core`), Expo SDK 58 + expo-router + NativeWind + React Hook Form + TanStack Query (app), Jest + RNTL 14 (app), Vitest (API, core, web).

**Spec:** `docs/superpowers/specs/2026-12-21-finora-cartoes-recorrentes-holerites-app-design.md`

## Global Constraints

- Textos de tela, mensagens de API e de validação em português do Brasil; identificadores, nomes de teste e comentários em inglês (testes da API seguem o padrão do arquivo, que já usa nomes em português).
- TDD: teste primeiro, ver falhar, implementar, ver passar.
- Mensagem do tipo errado: `Envie um PDF, PNG ou JPEG`. Limite do arquivo continua 5 MB (`MAX_PAYSLIP_BYTES`).
- Foto/imagem sem leitura com `requireRecognized`: 400 com `code: 'PAYSLIP_UNREADABLE'` e mensagem `Não deu para ler o holerite nesta imagem.`; nada no bucket nem no banco. (Desvio da spec, que dizia 422: o 400 com código segue o `BadRequestError` com `details` e o "Ler de novo", que já devolve 400 para holerite não lido.)
- Só imagem (câmera ou galeria) vai com `requireRecognized`; PDF nunca.
- Imagem do app em JPEG, qualidade 0,8.
- Tocar num cartão no Início continua abrindo o Extrato (não mexer em `accounts-carousel.tsx`).
- App: telas e testes em `apps/mobile/src/`; `app/` só reexporta. `Link` com `asChild`. `render`/`fireEvent` são async (RNTL 14). Sem `any`, sem non-null assertion.
- Dependências novas só `expo-image-picker` e `expo-document-picker`, via `pnpm --filter mobile exec expo install`.
- Commits em Conventional Commits, em português, com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Foto de celular com orientação EXIF (tirada em pé) chega girada: deve ser endireitada antes do OCR (teste na Tarefa 1).
2. Imagem gigante (mais de 25 MP) em JPEG: deve ser recusada antes de decodificar, como o PNG (teste na Tarefa 1).
3. "Enviar assim mesmo" depois de "não deu para ler" deve reenviar o mesmo arquivo sem `requireRecognized` e abrir o detalhe, sem pedir nova escolha (teste na Tarefa 9).
4. Permissão de câmera negada: mensagem e os outros caminhos continuam (teste na Tarefa 9).
5. Mesma imagem enviada de novo: o 409 vem antes da leitura e o app abre o holerite existente, mesmo com `requireRecognized` (testes nas Tarefas 2 e 9).

---

### Task 1: API aceita JPEG e endireita a foto

**Files:**
- Modify: `apps/api/src/lib/payslip/file-type.ts`, `apps/api/src/lib/payslip/image-text.ts`, `apps/api/src/lib/payslip/parse.ts`, `apps/api/src/http/routes/payslips/upload-payslip.ts` (mensagem), `apps/web/src/components/payslip-upload-dialog.tsx` (aceitar JPEG)
- Test: `apps/api/src/lib/payslip/file-type.test.ts`, `apps/api/src/http/routes/payslips/payslips.test.ts`, `apps/web/src/pages/payslips.test.tsx` (já cobre o diálogo de envio)

**Interfaces:**
- Produces: `PayslipFileType = 'pdf' | 'png' | 'jpg'`; `PAYSLIP_CONTENT_TYPES.jpg = 'image/jpeg'`; `readImageLines(image: Buffer): Promise<string[]>` para PNG e JPEG.

- [ ] **Step 1: testes que falham**
  - `file-type.test.ts`: `detectPayslipFileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))` é `'jpg'`.
  - `payslips.test.ts`, gerando os JPEG a partir do `BASE_FRIGOSUL_PAYSLIP_PNG` com `sharp`:
    - `'foto em JPEG é guardada como imagem e lida por OCR'`: `sharp(png).jpeg({ quality: 90 })` → 201, `payslipKey` chamado com `(userA, 'jpg')`, `putFile` com `'image/jpeg'`, `status: 'RECOGNIZED'`, `grossCents: 627024`, `netCents: 297000` (timeout 30 s).
    - `'foto em pé com orientação EXIF é endireitada antes do OCR'`: `sharp(png).rotate(-90).jpeg().withMetadata({ orientation: 6 })` → `status: 'RECOGNIZED'`.
    - `'JPEG acima de 25 MP não chega a ser decodificado'`: `sharp({ create: { width: 6000, height: 5000, channels: 3, background: '#fff' } }).jpeg({ quality: 1 })` → 201 com `status: 'UNRECOGNIZED'` (a leitura falha, o envio continua, como hoje).
    - O teste existente de texto renomeado passa a esperar `'Envie um PDF, PNG ou JPEG'`.
  - Web: o envio aceita um `File` `image/jpeg` com nome `.jpg`/`.jpeg` e a mensagem do arquivo vira `O arquivo precisa ser um PDF, PNG ou JPEG`.
- [ ] **Step 2:** `pnpm --filter @myfinances/api exec vitest run src/lib/payslip src/http/routes/payslips` → falham os novos.
- [ ] **Step 3: implementar**
  - Assinatura JPEG `FF D8 FF` em `SIGNATURES`.
  - `readImageLines`: largura/altura por `await sharp(image).metadata()` (sem o leitor de IHDR), mesmo `MAX_IMAGE_PIXELS` antes de decodificar; `.rotate()` antes de `.resize()`; a escala usa a largura já girada (com orientação 5–8, largura e altura trocam).
  - `parse.ts`: `png` ou `jpg` vão ao OCR; mensagem interna `Payslip is not a PDF or an image`.
  - Web: `ACCEPTED_FILES` com `image/jpeg` (`.jpg`, `.jpeg`), `accept="application/pdf,image/png,image/jpeg"` e textos `Selecione o arquivo PDF, PNG ou JPEG` / `O arquivo precisa ser um PDF, PNG ou JPEG`.
- [ ] **Step 4:** mesmo comando da API → PASS; `pnpm --filter web test -- payslip` → PASS.
- [ ] **Step 5: commit** `feat(api): holerite em JPEG, endireitado pela orientação da foto`

### Task 2: `requireRecognized` no envio

**Files:**
- Modify: `apps/api/src/http/routes/payslips/upload-payslip.ts`
- Test: `apps/api/src/http/routes/payslips/payslips.test.ts`

**Interfaces:**
- Produces: campo multipart `requireRecognized` (`'true'` liga; ausente ou outro valor desliga, validado por Zod em `fieldsSchema` como `z.enum(['true', 'false']).optional()`); resposta 400 `{ message: 'Não deu para ler o holerite nesta imagem.', code: 'PAYSLIP_UNREADABLE' }`.

- [ ] **Step 1: testes que falham**
  - `'com requireRecognized, imagem sem leitura dá 400 e não grava nada'`: PNG branco de 100×100 (`sharp({ create })`) e `{ name: 'requireRecognized', value: 'true' }` → 400, `res.json()` igual a `{ message: 'Não deu para ler o holerite nesta imagem.', code: 'PAYSLIP_UNREADABLE' }` (mais o que o handler já põe), `putFile` e `payslip.create` não chamados.
  - `'com requireRecognized, imagem lida nasce RECOGNIZED'`: o PNG da Base Frigosul → 201 `RECOGNIZED`.
  - `'com requireRecognized, arquivo repetido dá 409 antes da leitura'`: `findUnique` devolve `{ id: existingId }` → 409 com `payslipId: existingId`.
  - `'requireRecognized com valor desconhecido dá 400'`: `value: 'sim'` → 400.
- [ ] **Step 2:** `pnpm --filter @myfinances/api exec vitest run src/http/routes/payslips` → falham os novos.
- [ ] **Step 3:** depois do `parsePayslip` e antes do `putFile`: `if (!parsed && requireRecognized === 'true') throw new BadRequestError(UNREADABLE, { code: 'PAYSLIP_UNREADABLE' })`. Atualizar o `summary` da rota.
- [ ] **Step 4:** mesmo comando → PASS. Depois `pnpm --filter @myfinances/api test`, `pnpm --filter @myfinances/api exec tsc --noEmit`, `pnpm exec biome lint apps/api/src` → sem erro.
- [ ] **Step 5: commit** `feat(api): envio de holerite que só grava se reconhecer`

Sem teste de integração novo: o ramo novo sai antes de qualquer escrita, e o teste unitário prova que nem banco nem bucket são tocados.

### Task 3: cliente de holerite no core

**Files:**
- Modify: `packages/core/src/http/payslips.ts`
- Test: `packages/core/src/http/payslips.test.ts` (criar no padrão de `packages/core/src/http/goals.test.ts`)

**Interfaces:**
- Produces:
  - `type PayslipUploadFile = File | { uri: string; name: string; type: string }` (o segundo é o arquivo do React Native no `FormData`).
  - `UploadPayslipInput { competence: string; type: PayslipType; file: PayslipUploadFile; requireRecognized?: boolean }`.
  - `class UnreadablePayslipError extends Error` (nome `UnreadablePayslipError`, mensagem `Não deu para ler o holerite nesta imagem.`).
  - `uploadPayslip` manda `requireRecognized=true` só quando `true`; 400 com `code === 'PAYSLIP_UNREADABLE'` lança `UnreadablePayslipError`; o 409 continua `DuplicatePayslipError`.

- [ ] **Step 1: testes que falham**: com `requireRecognized: true` o corpo tem o campo `'true'`; sem ele, não tem; resposta 400 `{ code: 'PAYSLIP_UNREADABLE' }` → rejeita com `UnreadablePayslipError`; 400 sem esse código → rejeita com o `HTTPError` original.
- [ ] **Step 2:** `pnpm --filter @myfinances/core test -- payslips` → FAIL.
- [ ] **Step 3:** implementar. `body.append('file', input.file as Blob)` não serve (cast proibido sem razão): separar `appendFile(body, file)` que, para o objeto RN, usa a sobrecarga de `FormData.append` do React Native; documentar no comentário por que o tipo do DOM não descreve esse objeto e restringir o cast a essa linha.
- [ ] **Step 4:** `pnpm --filter @myfinances/core test && pnpm --filter @myfinances/core typecheck && pnpm --filter web test -- payslip` → PASS.
- [ ] **Step 5: commit** `feat(core): envio de holerite com arquivo do app e leitura obrigatória`

### Task 4: regras de formulário no core

**Files:**
- Create: `packages/core/src/card-cycle-form.ts`, `packages/core/src/recurrence-form.ts`, `packages/core/src/payslip-form.ts` e um `.test.ts` para cada
- Modify: `packages/core/src/index.ts` (exportar), `apps/web/src/components/card-cycle-form.tsx`, `apps/web/src/components/recurrence-form.tsx`, `apps/web/src/components/payslip-lines-editor.tsx`, `apps/web/src/components/recurrence-row.tsx` (se importa `KIND_LABELS`)

**Interfaces (mover do web, sem mudar comportamento nem textos):**
- `card-cycle-form.ts`: `cardCycleFormSchema`, `type CardCycleFormValues`, `cardCycleToInput(values): { closingDay: number; dueDay: number }`.
- `recurrence-form.ts`: `RECURRENCE_KIND_LABELS` (o `KIND_LABELS` de hoje), `MAX_INSTALLMENTS = 600`, `recurrenceFormSchema`, `type RecurrenceFormValues`, `canBePayroll`, `isPayroll`, `defaultPayrollSource(incomes: Recurrence[]): Recurrence | undefined`, `changedRecurrenceFields(recurrence: Recurrence, values: RecurrenceFormValues): UpdateRecurrenceInput`, `recurrenceToFormValues(recurrence?: Recurrence): RecurrenceFormValues` e `recurrenceCreateInput(values): CreateRecurrenceInput` (tirados do corpo do formulário do web).
- `payslip-form.ts`: `payslipLinesFormSchema`, `type PayslipLinesFormValues`, `payslipToFormValues(detail)`, `payslipLinesToInput(values): PayslipLinesInput`, `PAYSLIP_LINE_KINDS` (o `KINDS` de hoje).
- Um `centsToInput(cents: number | null): string` só, em `money.ts`, no lugar das duas cópias.

- [ ] **Step 1: testes que falham** nos três `.test.ts`, com as regras de hoje: dia de fechamento `0` e `32` recusados com `Fechamento: informe um dia de 1 a 31`; recorrente com `NTH_BUSINESS_DAY` e dia `24` → `Informe um dia de 1 a 23`; empréstimo com `remaining: '601'` → `Informe de 1 a 600 parcelas`; descontado em folha com recebimento escolhido aceita dia vazio; `changedRecurrenceFields` não manda `remainingInstallments` quando não mudou; `defaultPayrollSource` escolhe o "salario" de maior valor; holerite sem líquido → `Informe o líquido`; `centsToInput(123456)` é `'1234,56'` e `centsToInput(null)` é `''`.
- [ ] **Step 2:** `pnpm --filter @myfinances/core test` → FAIL.
- [ ] **Step 3:** mover o código; os componentes do web passam a importar do core.
- [ ] **Step 4:** `pnpm --filter @myfinances/core test && pnpm --filter web test && pnpm --filter web exec tsc --noEmit && pnpm lint` → PASS (os testes do web provam que o comportamento não mudou).
- [ ] **Step 5: commit** `refactor(core): regras dos formulários de cartão, recorrente e holerite compartilhadas`

### Task 5: Cartões no app

**Files:**
- Create: `apps/mobile/src/cards/cards-screen.tsx`, `card-detail-screen.tsx`, `card-face.tsx`, `card-cycle-form.tsx`, `cards-screen.test.tsx`, `card-detail-screen.test.tsx`; `apps/mobile/app/cards.tsx`, `apps/mobile/app/card/[id].tsx`
- Modify: `apps/mobile/src/tabs/profile-screen.tsx` e `profile-screen.test.tsx` (linha "Cartões" → `router.push('/cards')`)

**Interfaces:**
- Consumes: `listCards`, `currentBill`, `updateCardCycle`, `BILL_STATUS_LABELS` (`@myfinances/core/http/cards`); `cardCycleFormSchema`, `cardCycleToInput` (Tarefa 4).
- Produces: rotas `/cards` e `/card/[id]`.

- [ ] **Step 1: testes que falham** (padrão de `holdings-screen.test.tsx`: `withFetch`, `renderWithApi`, `expo-router` mockado):
  - lista: carregando; erro com `Não foi possível carregar os cartões.` e "Tentar novamente" refaz o pedido; cartão sem dias mostra o formulário e salvar faz `PATCH` com `{ closingDay: 5, dueDay: 12 }`; cartão com dias abre `router.push('/card/<id>')`; vazio `Nenhum cartão de crédito encontrado.`
  - detalhe: `Cartão não encontrado.`; chips no formato `Fechada · 10/01`; trocar de chip troca os lançamentos; "Ajustar fechamento/vencimento" abre a folha e dia `32` mostra `Fechamento: informe um dia de 1 a 31`.
  - Perfil: a linha "Cartões" leva a `/cards`.
- [ ] **Step 2:** `pnpm --filter mobile test -- src/cards src/tabs` → FAIL.
- [ ] **Step 3:** implementar com os textos do web; folha por `BottomSheet`; depois de salvar invalidar `cards` e `dashboard`. Sem olho de ocultar valores (ele vale só no Início e no Extrato).
- [ ] **Step 4:** mesmo comando → PASS; `pnpm --filter mobile exec tsc --noEmit && pnpm lint` → sem erro.
- [ ] **Step 5: commit** `feat(mobile): cartões e faturas`

### Task 6: lista de Recorrentes no app

**Files:**
- Create: `apps/mobile/src/recurring/recurring-screen.tsx`, `recurrence-item.tsx`, `recurring-screen.test.tsx`; `apps/mobile/app/recurring.tsx`
- Modify: `profile-screen.tsx` e teste (linha "Recorrentes" → `/recurring`)

**Interfaces:**
- Consumes: `listRecurrences`, `updateRecurrence`, `dismissRecurrence` (core); `RECURRENCE_KIND_LABELS` (Tarefa 4).
- Produces: rota `/recurring`; o item abre `router.push('/recurrence/<id>')`; "Novo recorrente" abre `router.push('/recurrence-form')`.

- [ ] **Step 1: testes que falham**: os quatro indicadores com os mesmos números do web (`Sai por mês`, `Entra por mês`, `Pago este mês` como `2 de 3`, `Empréstimos`); sugestão com Confirmar (manda o mesmo pedido do web) e Descartar (pede confirmação); abas Ativos/Quitados/Descartados filtram; busca por texto filtra; Reabrir/Reativar nas abas Quitados/Descartados; carregando, erro com "Tentar novamente" e vazio. Copiar textos e regras de `apps/web/src/pages/recurring.tsx` (o cálculo dos indicadores, se estiver no componente do web, vai para `packages/core/src/recurrence-form.ts` ou um `recurring-summary.ts` no core, com teste, e o web passa a usá-lo).
- [ ] **Step 2:** `pnpm --filter mobile test -- src/recurring src/tabs` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** mesmo comando, e `pnpm --filter web test -- recurring` se o web mudou → PASS.
- [ ] **Step 5: commit** `feat(mobile): lista de recorrentes`

### Task 7: detalhe e vínculos do recorrente no app

**Files:**
- Create: `apps/mobile/src/recurring/recurrence-detail-screen.tsx`, `link-transactions-sheet.tsx`, `recurrence-detail-screen.test.tsx`; `apps/mobile/app/recurrence/[id].tsx`

**Interfaces:**
- Consumes: `getRecurrence`, `listLinkCandidates`, `linkTransactions`, `unlinkTransaction`, `dismissRecurrence`, `deleteRecurrence`, `updateRecurrence` (core).
- Produces: "Editar" abre `router.push({ pathname: '/recurrence-form', params: { id } })`.

- [ ] **Step 1: testes que falham**, espelhando `recurrence-row.tsx` e `recurrence-link-dialog.tsx`: meses com situação; transações vinculadas e "Desvincular" com confirmação chama `unlinkTransaction`; "Vincular" lista candidatos, carrega a próxima página, marca vários e salva com `linkTransactions(id, [...])` e mostra o resultado (`LinkResult`); Descartar e Apagar com as confirmações do web e `router.back()` depois; erro do detalhe com "Tentar novamente".
- [ ] **Step 2:** `pnpm --filter mobile test -- src/recurring` → FAIL.
- [ ] **Step 3:** implementar; invalidar as mesmas chaves que o web invalida em cada ação.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: commit** `feat(mobile): detalhe e vínculos do recorrente`

### Task 8: formulário do recorrente no app

**Files:**
- Create: `apps/mobile/src/recurring/recurrence-form-screen.tsx`, `recurrence-form-screen.test.tsx`; `apps/mobile/app/recurrence-form.tsx` (parâmetro opcional `id`)

**Interfaces:**
- Consumes: `recurrenceFormSchema`, `recurrenceToFormValues`, `recurrenceCreateInput`, `changedRecurrenceFields`, `defaultPayrollSource`, `canBePayroll`, `isPayroll` (Tarefa 4); `createRecurrence`, `updateRecurrence`, `listRecurrences` (core); `listAccounts` (`@myfinances/core/http/transactions`).

- [ ] **Step 1: testes que falham**: criar manda o mesmo corpo que o web; editar manda só os campos mudados (`changedRecurrenceFields`); "Descontado em folha" aparece só para saída que não é "Fora da Pluggy", esconde a conta e sugere o salário principal; "Parcelas que faltam" só no Empréstimo; dia `0` mostra o erro do schema; erro da API aparece na tela e o botão não envia duas vezes.
- [ ] **Step 2:** `pnpm --filter mobile test -- src/recurring` → FAIL.
- [ ] **Step 3:** implementar com React Hook Form + `zodResolver` (padrão de `apps/mobile/src/goals/goal-form.tsx`) e `ChoiceChips` para as escolhas; ao salvar, `router.back()`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: commit** `feat(mobile): criar e editar recorrente`

### Task 9: Holerites no app, com foto

**Files:**
- Create: `apps/mobile/src/payslips/payslips-screen.tsx`, `upload-payslip-sheet.tsx`, `pick-payslip-file.ts`, `payslips-screen.test.tsx`, `upload-payslip-sheet.test.tsx`; `apps/mobile/app/payslips.tsx`
- Modify: `apps/mobile/package.json` (deps), `apps/mobile/app.json` (plugin `expo-image-picker` com `cameraPermission: 'O FINORA usa a câmera para fotografar o holerite.'` e `photosPermission: 'O FINORA abre suas fotos para você escolher o holerite.'`), `apps/mobile/jest.setup.ts` (mocks), `profile-screen.tsx` e teste (linha "Holerites" → `/payslips`)

**Interfaces:**
- Consumes: `listPayslips`, `uploadPayslip`, `DuplicatePayslipError`, `UnreadablePayslipError`, `PAYSLIP_TYPE_LABELS` (Tarefa 3).
- Produces:
  - `type PayslipSource = 'camera' | 'library' | 'pdf'`
  - `pickPayslipFile(source: PayslipSource): Promise<PickResult>` com `PickResult = { kind: 'picked'; file: { uri: string; name: string; type: string } } | { kind: 'cancelled' } | { kind: 'denied' }`. Câmera e galeria: `quality: 0.8`, só imagem, nome `holerite.jpg`, tipo `image/jpeg`. PDF: `getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true })`.

- [ ] **Step 1:** `pnpm --filter mobile exec expo install expo-image-picker expo-document-picker`; mocks no `jest.setup.ts` (`launchCameraAsync`, `launchImageLibraryAsync`, `requestCameraPermissionsAsync`, `getDocumentAsync` como `jest.fn`).
- [ ] **Step 2: testes que falham**
  - lista: carregando, erro com "Tentar novamente", vazio, item abre `router.push('/payslip/<id>')`.
  - folha: competência obrigatória (`Informe a competência`); "Tirar foto" envia com `requireRecognized` e abre o detalhe no sucesso; "Escolher PDF" envia sem `requireRecognized`.
  - não deu para ler: mostra `Não deu para ler o holerite nesta imagem.` e as dicas (`Deixe o papel reto e inteiro no quadro`, `Use boa luz, sem sombra nem reflexo`, `Toque na tela para focar no texto`); "Tirar outra foto" abre a câmera de novo; vindo da galeria o botão é "Escolher outra imagem"; "Enviar assim mesmo" reenvia **o mesmo arquivo** sem `requireRecognized`, sem abrir a câmera, e abre o detalhe.
  - permissão negada: `Sem acesso à câmera. Libere nas configurações do celular ou escolha uma imagem ou um PDF.` e os dois outros botões continuam.
  - cancelar a câmera não mostra erro.
  - duplicado: `Este holerite já foi enviado.` e abre o existente (`DuplicatePayslipError.payslipId`), também quando veio de foto.
  - durante o envio os botões ficam desabilitados e a folha diz `Lendo o holerite…`.
- [ ] **Step 3:** `pnpm --filter mobile test -- src/payslips src/tabs` → FAIL.
- [ ] **Step 4:** implementar. Competência com o `MonthField` que o app já tem; tipo com `ChoiceChips`. Depois do envio invalidar `payslips`.
- [ ] **Step 5:** mesmo comando → PASS; `pnpm --filter mobile exec tsc --noEmit && pnpm lint`.
- [ ] **Step 6: commit** `feat(mobile): holerites com foto que pede outra quando não dá para ler`

### Task 10: detalhe do holerite no app

**Files:**
- Create: `apps/mobile/src/payslips/payslip-detail-screen.tsx`, `payslip-lines-form.tsx`, `payslip-detail-screen.test.tsx`; `apps/mobile/app/payslip/[id].tsx`

**Interfaces:**
- Consumes: `getPayslip`, `savePayslipLines`, `reprocessPayslip`, `getPayslipFileUrl`, `deletePayslip` (core); `payslipLinesFormSchema`, `payslipToFormValues`, `payslipLinesToInput`, `PAYSLIP_LINE_KINDS` (Tarefa 4).

- [ ] **Step 1: testes que falham**, espelhando `apps/web/src/pages/payslip-detail.tsx`: situação, totais e verbas; lançar à mão (adicionar e remover provento/desconto, salvar manda `payslipLinesToInput`); "Ler de novo" pede a mesma confirmação do web antes de trocar linhas lançadas à mão e mostra a mensagem de erro do 400; "Abrir arquivo" chama `Linking.openURL` com a URL de `getPayslipFileUrl`; "Excluir" com confirmação chama `deletePayslip` e volta; o depósito conferido aparece como no web; 404 mostra a mensagem do web.
- [ ] **Step 2:** `pnpm --filter mobile test -- src/payslips` → FAIL.
- [ ] **Step 3:** implementar; `useFieldArray` como no web.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: commit** `feat(mobile): detalhe do holerite e lançamento à mão`

### Task 11: fechamento

- [ ] **Step 1:** em paralelo: `pnpm --filter @myfinances/api test`, `pnpm --filter @myfinances/core test`, `pnpm --filter web test`, `pnpm --filter mobile test`; depois `pnpm lint` e `pnpm build`. Tudo verde; registrar à parte qualquer falha que já existia.
- [ ] **Step 2:** CLAUDE.md, em "Decisões de produto": no item do leitor de holerite, acrescentar `JPEG (foto do app) também; foto e imagem do app só gravam se reconhecidas (requireRecognized), com "Enviar assim mesmo" para lançar à mão`. Em Comandos/Mobile, nada (sem comando novo).
- [ ] **Step 3:** revisar o diff inteiro (textos fora do português, código morto, testes enfraquecidos).
- [ ] **Step 4: commit** `docs: holerite por foto no CLAUDE.md`
- [ ] **Step 5:** pedir ao João que teste no celular com uma foto real de holerite (risco principal da spec).
