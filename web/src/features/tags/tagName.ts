import { z } from 'zod'
import { foldForSearch } from '@/lib/search'

export const nameLimit = 40

// The tag name rule, which tag groups follow too (GLOSSARY: Tag group); the API holds the same one and alone knows which names are taken.
export const tagName = (missing: string) =>
  z
    .string()
    .trim()
    .min(1, missing)
    // Zod 4 counts code points, as the API does, so an emoji is one character.
    .max(nameLimit, `Keep it to ${String(nameLimit)} characters.`)

// The name a picker can create from what is typed: none when it breaks the name rule or a tag has it already. Stricter
// than the API, which lets "Lodz" sit beside "Łódź": a picker finds one by the other, so it takes them for the same tag.
export const newTagName = (
  typed: string,
  tags: readonly { name: string }[],
) => {
  const { data: name } = tagName('').safeParse(typed)
  return name !== undefined &&
    !tags.some((tag) => foldForSearch(tag.name) === foldForSearch(name))
    ? name
    : undefined
}
