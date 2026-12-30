import { useLayoutEffect } from 'react'

type RGB = [number, number, number]

// The lightest thing accent text sits on (a dialog) under its own 16% tint, as on a tinted button.
const dialog: RGB = [0x1e, 0x1e, 0x22]
const surface: RGB = [0x1a, 0x1a, 0x1d]
const paper: RGB = [0xf6, 0xf7, 0xfa]
const readable = 4.5
// Text on a solid button: the boards' ink where it reads, else white. Black covers the few reds where neither does.
const inks = ['#08172e', '#ffffff', '#000000']

const parse = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]
const toHex = (rgb: RGB) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

// WCAG 2 relative luminance and contrast.
function luminance(rgb: RGB) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as RGB
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: RGB, b: RGB) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// The same hue and saturation (HSL) at another lightness.
function shade(rgb: RGB, change: number): RGB {
  const [r, g, b] = rgb.map((v) => v / 255) as RGB
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const chroma = max - min
  const s = chroma ? chroma / (1 - Math.abs(2 * l - 1)) : 0
  let hue = 0
  if (chroma) {
    if (max === r) hue = ((g - b) / chroma + 6) % 6
    else if (max === g) hue = (b - r) / chroma + 2
    else hue = (r - g) / chroma + 4
  }
  const light = Math.min(1, Math.max(0, l + change))
  const reach = s * Math.min(light, 1 - light)
  return [0, 8, 4].map((n) => {
    const k = (n + hue * 2) % 12
    return 255 * (light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  }) as RGB
}

// The nearest shade that passes; white or black, at the end of the scale, always does.
function shadeUntil(rgb: RGB, step: number, passes: (rgb: RGB) => boolean) {
  let found = rgb
  for (let i = 1; !passes(found) && i <= 1 / Math.abs(step); i++)
    found = shade(rgb, step * i)
  return found
}

// GLOSSARY: Leading colour. A picked colour can be too dark for text on Graphite, so it has two shades: `fill`, solid
// buttons, is the colour as picked (lighter only when it would melt into a card), and `text`, for links, outlines and
// bars, is the nearest one that reads.
export function accentShades(hex: string) {
  const picked = parse(hex)
  const fill = shadeUntil(picked, 0.005, (c) => contrast(c, surface) >= 2)
  const text = shadeUntil(picked, 0.005, (c) => {
    const tinted = c.map((v, i) => v * 0.16 + (dialog[i] ?? 0) * 0.84) as RGB
    return contrast(c, tinted) >= readable
  })
  return {
    fill: toHex(fill),
    text: toHex(text),
    ink:
      inks.find((ink) => contrast(parse(ink), fill) >= readable) ?? '#000000',
  }
}

// The nearest shade that reads on a white report.
export const accentOnPaper = (hex: string) =>
  toHex(shadeUntil(parse(hex), -0.005, (c) => contrast(c, paper) >= readable))

// Colours everything inside `target`: <html> for the saved colour, <body> for a preview over it. index.css derives the rest.
export function usePaintAccent(
  target: 'documentElement' | 'body',
  hex: string,
) {
  useLayoutEffect(() => {
    const { style } = document[target]
    const { fill, text, ink } = accentShades(hex)
    const tokens = {
      '--color-accent': text,
      '--color-accent-fill': fill,
      '--color-accent-ink': ink,
    }
    for (const [token, value] of Object.entries(tokens))
      style.setProperty(token, value)
    return () => {
      for (const token of Object.keys(tokens)) style.removeProperty(token)
    }
  }, [target, hex])
}
