import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

// Zod's max counts characters (code points), as the API's 60 does.
const saveSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Give it a name.')
    .max(60, 'Up to 60 characters.'),
})

// Cut by code points, so an emoji at the edge isn't split in half.
export const suggestedName = (title: string) =>
  Array.from(title).slice(0, 60).join('').trim()

export function useInsightName(name: string) {
  return useForm({
    resolver: zodResolver(saveSchema),
    defaultValues: { name },
  })
}
