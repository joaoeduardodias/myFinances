import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderTokensCss } from './css'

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
