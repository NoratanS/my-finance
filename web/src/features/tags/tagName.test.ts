import { expect, test } from 'vitest'
import { newTagName } from '@/features/tags/tagName'

const tags = [{ name: 'Cinema' }, { name: 'Żabka' }]

test('a typed name is new unless a tag has it, ignoring case, spaces around it and Polish letters', () => {
  expect(newTagName('  Bar ', tags)).toBe('Bar')
  expect(newTagName('Cine', tags)).toBe('Cine')
  expect(newTagName(' cINEMA ', tags)).toBeUndefined()
  expect(newTagName('Z\u0307abka', tags)).toBeUndefined()
  expect(newTagName('zabka', tags)).toBeUndefined()
})

test('an empty name, or one over 40 characters, makes no tag', () => {
  expect(newTagName('   ', tags)).toBeUndefined()
  expect(newTagName('🎬'.repeat(40), tags)).toBe('🎬'.repeat(40))
  expect(newTagName('a'.repeat(41), tags)).toBeUndefined()
})
