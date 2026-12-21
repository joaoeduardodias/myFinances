# Cartões, Recorrentes e Holerites no app

Parte 9 do programa (`2026-12-08-finora-programa-design.md`): as três telas que existem só no web passam a existir no app nativo, com as mesmas funções. Data: 2026-12-21.

## Por quê

Paridade total entre web e app (decisão do João). Hoje o app não mostra faturas do cartão, não deixa cuidar de recorrentes e não recebe holerite.

## Decisões do João

1. **Holerite pela câmera:** além de escolher um PDF ou um print, o app tira foto do papel. É mais prático para o usuário.
2. **Foto ruim pede outra (caminho A):** a imagem é lida antes de gravar. Se o leitor não reconhecer, nada é gravado e o app pede outra foto, com dicas, ou deixa "Enviar assim mesmo" (grava para lançar à mão, como hoje).

## Chamadas minhas (para o João conferir)

- **Ordem de entrega:** Cartões, depois Recorrentes, depois Holerites. Cada uma é uma entrega com commit próprio; a do holerite inclui a mudança na API.
- **Acesso:** as três abrem pelo Perfil, em linhas novas junto de Conexões e Patrimônio. Tocar num cartão no Início continua abrindo o Extrato (decisão anterior).
- **Câmera do sistema** pelo `expo-image-picker` (funciona no Expo Go); PDF pelo `expo-document-picker`. Abrir o arquivo guardado pelo `Linking.openURL` com a URL assinada que a API já devolve.
- **Só imagem pede leitura antes de gravar** (câmera ou galeria). PDF segue como hoje: PDF que não lê não é problema de foto.
- **JPEG também no web:** com a API aceitando JPEG, o envio do web passa a aceitar `image/jpeg`.

## Abordagens consideradas (holerite com foto ruim)

- **A. Conferir antes de gravar (escolhida pelo João).** Um campo no envio diz "só grave se reconhecer". Sem holerite ilegível na lista; "Enviar assim mesmo" lê a foto duas vezes.
- B. Gravar sempre e "Trocar foto" no detalhe. Rota nova de troca de arquivo e um holerite ilegível que precisa ser aberto para consertar.
- C. Scanner de documento nativo (recorta e endireita). Melhor imagem, mas exige build próprio e o app sai do Expo Go. Fica fora; pode somar à A depois.

## O que muda

### API (só holerite)

1. **JPEG aceito.** `detectPayslipFileType` reconhece a assinatura `FF D8 FF` (`jpg`, `image/jpeg`). O OCR lê qualquer imagem aceita: as dimensões vêm do `sharp().metadata()` (não mais do cabeçalho PNG), conferidas contra o mesmo `MAX_IMAGE_PIXELS` antes de decodificar, e a imagem é girada pela orientação EXIF (`.rotate()`) antes da escala e do cinza. Mensagem do arquivo errado: "Envie um PDF, PNG ou JPEG". O limite de 5 MB continua.
2. **`requireRecognized`.** Campo opcional do formulário (`"true"`). Com ele e sem reconhecimento, a resposta é 422 com código `PAYSLIP_UNREADABLE` e a mensagem "Não deu para ler o holerite nesta imagem." Nada vai para o bucket nem para o banco. A conferência de duplicado continua antes da leitura (é barata e devolve o holerite já enviado).
3. O cliente compartilhado (`packages/core/src/http/payslips.ts`) ganha a opção `requireRecognized` no `uploadPayslip` e um erro próprio para o 422 (como o `DuplicatePayslipError`).

### App

**Cartões** (`/cards` e `/cards/[id]`), espelho do web:
- Lista: cartões sem dias de fechamento/vencimento mostram o formulário dos dias; os outros mostram a face do cartão com a fatura atual e abrem o detalhe. Vazio: "Nenhum cartão de crédito encontrado."
- Detalhe: face do cartão, faturas em chips ("Fechada · 10/01"), lançamentos da fatura escolhida, e "Ajustar fechamento/vencimento" numa folha.

**Recorrentes** (`/recurring`, `/recurring/[id]`, formulário em tela própria), espelho do web:
- Indicadores (Sai por mês, Entra por mês, Pago este mês, Empréstimos), sugestões com Confirmar/Descartar, abas Ativos/Quitados/Descartados, busca e os mesmos grupos.
- Detalhe: meses, transações vinculadas com Desvincular, Vincular (candidatos paginados, como o diálogo do web), Editar, Descartar, Apagar e Reabrir/Reativar com as mesmas confirmações.
- Formulário com os mesmos campos e regras do web (tipo, direção, valor, regra do dia, conta opcional, parcelas que faltam, descontado em folha e o recebimento de onde sai). As regras de validação que hoje estão no componente do web vão para `packages/core` e passam a valer nos dois, como foi feito com `goal-form`.

**Holerites** (`/payslips` e `/payslips/[id]`):
- Lista como a do web, com "Enviar holerite".
- Envio numa folha: competência, tipo e o arquivo por "Tirar foto", "Escolher imagem" ou "Escolher PDF". Foto e imagem vão com `requireRecognized`, em JPEG com qualidade 0,8.
- **Não deu para ler:** a folha mostra as dicas (papel reto e inteiro no quadro, boa luz, sem sombra nem reflexo, foco no texto) e os botões "Tirar outra foto" (ou "Escolher outra imagem", conforme a origem) e "Enviar assim mesmo", que reenvia sem `requireRecognized` e abre o detalhe para lançar à mão.
- Duplicado: avisa e abre o holerite já enviado, como no web.
- Detalhe: situação, verbas e totais, editor das linhas para lançar à mão, "Ler de novo" com a mesma confirmação do web, "Abrir arquivo" e "Excluir" com confirmação.
- Permissão de câmera recusada: mensagem em português e os outros dois caminhos continuam.

## Fora do escopo

- Scanner de documento, recorte automático e medida de nitidez no celular.
- Melhorar o OCR para fotos (o pré-processamento segue o de hoje mais a rotação). Holerite de outros layouts.
- Mudar o Início ou o web além do `accept` do envio.

## Riscos

- Não há foto real de holerite para teste. O leitor exige que as verbas batam com os totais, então foto inclinada ou com sombra deve falhar com frequência. O caminho A deixa isso visível em vez de gravar lixo, mas o João precisa testar com uma foto de verdade. Se quase toda foto falhar, a saída é a abordagem C ou mexer no pré-processamento, numa spec à parte.
- Uma foto em resolução cheia pode passar de 5 MB. A qualidade 0,8 deve bastar; se passar, a API devolve a mensagem de tamanho que já existe.

## Testes

- API: JPEG aceito e reconhecido pela assinatura; arquivo de outro tipo recusado; `requireRecognized` sem leitura → 422 sem gravar nada (nem banco nem bucket); com leitura → 201; sem o campo → comportamento de hoje; duplicado continua 409 antes da leitura. Integração com Postgres no fluxo do envio.
- Core: regras do formulário de recorrente e o erro novo do cliente.
- App (RNTL): cada tela com carregando, erro com "Tentar novamente", vazio e caminho principal; "não deu para ler" com as duas saídas; permissão de câmera recusada. `expo-image-picker` e `expo-document-picker` mockados no `jest.setup`.
- Web: os testes existentes continuam passando.
