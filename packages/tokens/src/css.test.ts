import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderTokensCss, tailwindColors, toNativeVariables } from './css'
import { themes } from './themes'

describe('renderTokensCss', () => {
  const css = renderTokensCss()
  const darkStart = css.indexOf('.dark')

  it('puts the light background in :root', () => {
    expect(css.slice(0, darkStart)).toContain('--background: #FAF8FF;')
  })

  it('puts the dark background in .dark', () => {
    expect(css.slice(darkStart)).toContain('--background: #0E1626;')
  })

  it('keeps tokens.css in sync with the generator', () => {
    const file = readFileSync(resolve(__dirname, '../tokens.css'), 'utf8')
    if (file !== css) {
      throw new Error(
        'tokens.css is stale: run pnpm --filter @myfinances/tokens generate',
      )
    }
  })
})

describe('tailwindColors', () => {
  it('reads a solid token through its channels, so opacity modifiers work', () => {
    expect(tailwindColors.primary).toBe(
      'rgb(var(--primary-rgb) / <alpha-value>)',
    )
  })

  it('keeps a token that already has alpha as a plain variable', () => {
    expect(tailwindColors.border).toBe('var(--border)')
  })
})

describe('toNativeVariables', () => {
  const variables = toNativeVariables(themes.dark)

  it('keeps the plain color variables', () => {
    expect(variables['--primary']).toBe('#3DBE8F')
  })

  it('adds the rgb channels of each solid token', () => {
    expect(variables['--primary-rgb']).toBe('61 190 143')
    expect(variables['--background-rgb']).toBe('14 22 38')
  })

  it('leaves out channels for a token that already has alpha', () => {
    expect(variables).not.toHaveProperty('--border-rgb')
  })
})
