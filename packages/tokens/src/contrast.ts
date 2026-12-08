// WCAG 2.1 contrast ratio. Accepts #RRGGBB and rgba(r,g,b,a); alpha is composited over the background.
type Rgb = [number, number, number]

function parseOpaque(color: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(color)
  if (!match?.[1]) throw new Error(`Unsupported color: ${color}`)
  const hex = match[1]
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ]
}

function resolveColor(color: string, background: Rgb): Rgb {
  const match =
    /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i.exec(color)
  if (!match) return parseOpaque(color)
  const alpha = Number(match[4])
  const channels: Rgb = [Number(match[1]), Number(match[2]), Number(match[3])]
  return [0, 1, 2].map((i) => {
    const fg = channels[i] ?? 0
    const bg = background[i] ?? 0
    return fg * alpha + bg * (1 - alpha)
  }) as Rgb
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }) as Rgb
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

export function contrastRatio(fg: string, bg: string): number {
  const background = parseOpaque(bg)
  const a = luminance(resolveColor(fg, background))
  const b = luminance(background)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
