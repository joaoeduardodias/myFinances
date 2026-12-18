export type ThemeName = 'light' | 'dark'

export const tokenNames = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'income',
  'essential',
  'avoidable',
  'emergency',
  'debt',
  'unclassified',
  'border',
  'input',
  'ring',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'sidebar',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-accent',
  'sidebar-accent-foreground',
  'sidebar-border',
  'sidebar-ring',
  'ink-2',
  'attention',
  'open-finance',
  'surface-elevated',
  'ai-from',
  'ai-to',
] as const

export type TokenName = (typeof tokenNames)[number]

type Pair = readonly [light: string, dark: string]

const palette: Record<TokenName, Pair> = {
  background: ['#FAF8FF', '#0E1626'],
  foreground: ['#131B2E', '#E7ECF5'],
  card: ['#FFFFFF', '#162033'],
  'card-foreground': ['#131B2E', '#E7ECF5'],
  popover: ['#FFFFFF', '#26334D'],
  'popover-foreground': ['#131B2E', '#E7ECF5'],
  primary: ['#047857', '#3DBE8F'],
  'primary-foreground': ['#FFFFFF', '#04261A'],
  secondary: ['#F2F3FF', '#1D2940'],
  'secondary-foreground': ['#131B2E', '#E7ECF5'],
  muted: ['#F2F3FF', '#1D2940'],
  // Same hue, lightness only: light darkened from #6E7A73 (4.25:1 on background)
  // and then from #6A756E (4.34:1 on muted); dark lightened from #8391A8
  // (3.96:1 on popover) and then from #8F9CB0 (4.34:1 as placeholder on the
  // input fill).
  'muted-foreground': ['#68726B', '#98A5B9'],
  accent: ['#F2F3FF', '#1D2940'],
  'accent-foreground': ['#131B2E', '#E7ECF5'],
  // Status colors (destructive, income, attention) also label pills on a 15%
  // tint of themselves, so light was darkened for that, same hue: #DC2626,
  // #05875F and #B36205 gave about 3.7:1 there.
  destructive: ['#C22121', '#FF8A80'],
  income: ['#047452', '#4CC79A'], // light first darkened from #059669 (3.77:1 on card)
  essential: ['#3B5BDB', '#8EA8FF'],
  avoidable: ['#D97706', '#F2B856'],
  emergency: ['#9333EA', '#C49BFF'],
  debt: ['#BE123C', '#FF8FA3'],
  unclassified: ['#6E7A73', '#8391A8'],
  border: ['rgba(15,23,42,0.06)', 'rgba(226,232,240,0.08)'],
  input: ['#849A8B', '#536A99'], // both lightened/darkened from #BDC9C1 / #2E3B55 (1.71 / 1.45:1 on card), same hue
  ring: ['#047857', '#4CC79A'],
  'chart-1': ['#047857', '#4CC79A'],
  'chart-2': ['#0D9488', '#5EC8C0'],
  'chart-3': ['#2563EB', '#7AA7FF'],
  'chart-4': ['#D97706', '#F2B856'],
  'chart-5': ['#9333EA', '#C49BFF'],
  sidebar: ['#FFFFFF', '#162033'],
  'sidebar-foreground': ['#131B2E', '#E7ECF5'],
  'sidebar-primary': ['#047857', '#4CC79A'],
  'sidebar-primary-foreground': ['#FFFFFF', '#04261A'],
  'sidebar-accent': ['#F2F3FF', '#1D2940'],
  'sidebar-accent-foreground': ['#131B2E', '#E7ECF5'],
  'sidebar-border': ['rgba(15,23,42,0.06)', 'rgba(226,232,240,0.08)'],
  'sidebar-ring': ['#047857', '#4CC79A'],
  'ink-2': ['#3E4943', '#B4BFD1'],
  attention: ['#9A5404', '#F2B856'], // light first darkened from #D97706 (3.19:1 on card)
  'open-finance': ['#2563EB', '#7AA7FF'],
  'surface-elevated': ['#FFFFFF', '#26334D'],
  'ai-from': ['#065F46', '#064E3B'],
  // Light darkened from #0D9488 (3.74:1 with white text) and then from #0C857A
  // (3.97:1 with the 90% white of secondary text), same hue.
  'ai-to': ['#0B796F', '#0F766E'],
}

function pick(index: 0 | 1): Record<TokenName, string> {
  return Object.fromEntries(
    tokenNames.map((name) => [name, palette[name][index]]),
  ) as Record<TokenName, string>
}

export const themes: Record<ThemeName, Record<TokenName, string>> = {
  light: pick(0),
  dark: pick(1),
}

export const fonts = { display: 'Plus Jakarta Sans', label: 'Inter' } as const

export const radius = { sm: 8, md: 12, lg: 16, xl: 24 } as const
