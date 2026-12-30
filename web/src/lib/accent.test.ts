import { expect, test } from 'vitest'
import { accentOnPaper, accentShades } from '@/lib/accent'

test('the blue the app came with is left as it was', () => {
  expect(accentShades('#7fb0ff')).toEqual({
    fill: '#7fb0ff',
    text: '#7fb0ff',
    ink: '#08172e',
  })
})

test('phthalo green stays itself on buttons, under white text, and lightens for links', () => {
  const { fill, text, ink } = accentShades('#027363')

  expect(fill).toBe('#027363')
  expect(ink).toBe('#ffffff')
  expect(text).not.toBe('#027363')
})

test('any colour gives readable shades, on screen and on paper', () => {
  const steps = ['00', '33', '66', '99', 'cc', 'ff']
  const picks = steps.flatMap((r) =>
    steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)),
  )

  for (const pick of picks) {
    const { fill, text, ink } = accentShades(pick)
    // A dialog, the lightest surface links sit on, and the report's card.
    expect(ratio(text, '#1e1e22'), pick).toBeGreaterThanOrEqual(4.5)
    expect(ratio(ink, fill), pick).toBeGreaterThanOrEqual(4.5)
    expect(ratio(accentOnPaper(pick), '#f6f7fa'), pick).toBeGreaterThanOrEqual(
      4.45,
    )
  }
})

// WCAG 2 contrast, worked out apart from the code under test.
function ratio(a: string, b: string) {
  const light = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
      const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255
      return (
        sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
      )
    }, 0.05)
  return Math.max(light(a), light(b)) / Math.min(light(a), light(b))
}
