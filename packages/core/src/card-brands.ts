/**
 * Cores aproximadas dos cartões mais comuns, achadas pelo nome; o resto fica
 * grafite. Os tons claros das marcas (laranja, verde, azul-claro) foram
 * escurecidos para o texto branco passar de 4,5:1.
 */
export interface CardGradient {
  from: string
  to: string
}

export const CARD_BRANDS: (CardGradient & { match: RegExp })[] = [
  { match: /nubank|nu\b/i, from: '#820ad1', to: '#4a0577' },
  { match: /inter/i, from: '#b35500', to: '#c84f00' },
  { match: /ita[uú]/i, from: '#a54e00', to: '#003399' },
  { match: /c6/i, from: '#2b2b2b', to: '#0a0a0a' },
  { match: /santander/i, from: '#ec0000', to: '#8f0000' },
  { match: /bradesco/i, from: '#cc092f', to: '#7a0019' },
  { match: /caixa/i, from: '#0070af', to: '#003f66' },
  { match: /brasil|\bbb\b|ourocard/i, from: '#465eff', to: '#1c2a8c' },
  { match: /picpay/i, from: '#178842', to: '#0f7a39' },
  { match: /mercado ?pago/i, from: '#007ca4', to: '#00669c' },
]

export const FALLBACK_CARD_GRADIENT: CardGradient = {
  from: '#314158',
  to: '#020618',
}

export function cardGradientFor(name: string): CardGradient {
  return CARD_BRANDS.find((b) => b.match.test(name)) ?? FALLBACK_CARD_GRADIENT
}
