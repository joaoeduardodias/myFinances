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

describe.each(names)('%s theme', (name) => {
  const theme = themes[name]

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

describe('themes', () => {
  it('has the same keys in both themes', () => {
    expect(Object.keys(themes.light)).toEqual(Object.keys(themes.dark))
  })
})
