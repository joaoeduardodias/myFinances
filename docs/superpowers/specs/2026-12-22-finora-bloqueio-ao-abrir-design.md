# FINORA — bloqueio ao abrir no app (parte 8b, biometria/PIN)

Fecha a decisão "Biometria e PIN" do programa (`2026-12-08-finora-programa-design.md`). Só no app nativo; a API e o web não mudam.

## Intenção

O João quer que o app peça o desbloqueio a cada abertura. Face ID no iPhone fica para depois (pede build de desenvolvimento; no Expo Go o iPhone cai na senha do aparelho).

## Abordagens

- **A. Bloqueio do aparelho (`expo-local-authentication`) — escolhida pelo João.** Sem PIN do app: pede o que o aparelho tiver (senha hoje no Expo Go; Face ID/digital quando houver build). O Face ID depois vira só a frase `NSFaceIDUsageDescription` no `app.json`, sem código novo. Esqueceu: é a senha do celular.
- B. PIN próprio no cofre, Face ID somado depois: mais código e risco (criar/trocar PIN, tentativas, esqueci). Rejeitada.
- C. A + B: dobra o trabalho sem ganho para uso pessoal. Rejeitada.

## Comportamento

- Perfil ganha "Bloquear ao abrir", desligado por padrão. Ligar pede o desbloqueio uma vez e só liga se der certo; desligar não pede.
- Aparelho sem senha nem biometria cadastrada: a opção aparece desabilitada com o motivo.
- Com a opção ligada e sessão ativa, o app fica coberto pela tela de bloqueio:
  - ao abrir do zero;
  - ao voltar do segundo plano depois de **3 minutos ou mais** fora (decisão do João; o iPhone mantém o app vivo por dias, e travar só no início do zero quase nunca travaria). Trocar de app por segundos não trava.
- A tela de bloqueio pede o desbloqueio sozinha ao aparecer; cancelou ou falhou, fica com "Desbloquear" e "Sair" (sair encerra a sessão, como no Perfil).
- Sem sessão (login, boas-vindas) não há bloqueio.
- A preferência fica no aparelho (AsyncStorage, como o tema e o olho). Enquanto não foi lida, o app fica coberto (falha fechada, como o olho).
- A tela coberta não mostra valores: é uma camada por cima, sem renderizar dados atrás dela visíveis.

## Fora do escopo

- Face ID real (build de desenvolvimento), PIN próprio, tempo configurável, bloqueio no web.

## Testes

- Regra pura de "deve travar" (abertura, volta após ≥ 1 min, volta em menos, preferência desligada, sem sessão).
- RNTL: tela de bloqueio desbloqueia no sucesso, fica com "Desbloquear" no cancelamento, "Sair" encerra a sessão; preferência não lida cobre o app; Perfil liga só com desbloqueio confirmado e mostra desabilitado sem senha no aparelho. `expo-local-authentication` mockado no `jest.setup`.
