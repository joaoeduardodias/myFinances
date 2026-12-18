import { contrastRatio } from '@myfinances/tokens'
import { describe, expect, it } from 'vitest'
import {
  CARD_BRANDS,
  cardGradientFor,
  FALLBACK_CARD_GRADIENT,
} from './credit-card-face'

describe('card face gradients', () => {
  it.each(
    [...CARD_BRANDS, FALLBACK_CARD_GRADIENT].flatMap(({ from, to }) => [
      from,
      to,
    ]),
  )('white text on %s has at least 4.5:1', (stop) => {
    expect(contrastRatio('#FFFFFF', stop)).toBeGreaterThanOrEqual(4.5)
  })

  it('picks the brand by the card name', () => {
    expect(cardGradientFor('Nubank Ultravioleta')).toBe(CARD_BRANDS[0])
  })

  it('falls back to graphite for unknown names', () => {
    expect(cardGradientFor('Cartão da loja')).toBe(FALLBACK_CARD_GRADIENT)
  })
})
