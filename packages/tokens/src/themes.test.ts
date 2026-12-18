import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import { type ThemeName, themes } from './themes'

const names: ThemeName[] = ['light', 'dark']

const textPairs = [
  ['foreground', 'background'],
  ['foreground', 'card'],
  ['foreground', 'secondary'],
  ['foreground', 'popover'],
  ['muted-foreground', 'card'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'muted'],
  ['muted-foreground', 'popover'],
  ['ink-2', 'card'],
  ['primary-foreground', 'primary'],
  ['sidebar-primary', 'sidebar'],
  ['destructive', 'card'],
  ['income', 'card'],
  ['attention', 'card'],
  ['open-finance', 'card'],
] as const

const graphicTokens = [
  'essential',
  'avoidable',
  'emergency',
  'debt',
  'unclassified',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'input',
] as const

// Status pills and placeholders sit on a translucent layer over the card.
function overCard(color: string, alpha: number, card: string): string {
  const channels = (hex: string) =>
    [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
  const fg = channels(color)
  const bg = channels(card)
  const mixed = fg.map((c, i) =>
    Math.round(c * alpha + (bg[i] ?? 0) * (1 - alpha)),
  )
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

const statusTokens = ['income', 'destructive', 'attention'] as const

describe.each(names)('%s theme', (name) => {
  const theme = themes[name]

  it.each(statusTokens)(
    'text %s on its own 15%% tint has at least 4.5:1',
    (token) => {
      const tint = overCard(theme[token], 0.15, theme.card)
      expect(contrastRatio(theme[token], tint)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each(['ai-from', 'ai-to'] as const)(
    'white at 90%% on %s has at least 4.5:1',
    (token) => {
      expect(
        contrastRatio('rgba(255,255,255,0.9)', theme[token]),
      ).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each(textPairs)('text %s on %s has at least 4.5:1', (fg, bg) => {
    expect(contrastRatio(theme[fg], theme[bg])).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['ai-from', 'ai-to'] as const)(
    'white on %s has at least 4.5:1',
    (token) => {
      expect(contrastRatio('#FFFFFF', theme[token])).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each(graphicTokens)('%s on card has at least 3:1', (token) => {
    expect(contrastRatio(theme[token], theme.card)).toBeGreaterThanOrEqual(3)
  })
})

describe('dark theme inputs', () => {
  it('placeholder on the input fill (input at 30%) has at least 4.5:1', () => {
    const { dark } = themes
    const fill = overCard(dark.input, 0.3, dark.card)
    expect(
      contrastRatio(dark['muted-foreground'], fill),
    ).toBeGreaterThanOrEqual(4.5)
  })
})

describe('themes', () => {
  it('has the same keys in both themes', () => {
    expect(Object.keys(themes.light)).toEqual(Object.keys(themes.dark))
  })
})
