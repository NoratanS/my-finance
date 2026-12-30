import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { expect, test } from 'vitest'
import { tagQueries } from '@/features/tags/tagQueries'
import { useDropDeletedTags } from '@/features/tags/useDropDeletedTags'
import { server } from '@/test/server'
import { tag, tagsListed } from '@/test/tagHandlers'

// A form's picked tags beside the tag list, as TagField keeps it loaded.
function PickedTags({ initial }: { initial: number[] }) {
  const tags = useQuery(tagQueries.list())
  const [picked, setPicked] = useState(initial)
  const pickedRef = useRef(picked)
  const dropDeletedTags = useDropDeletedTags(
    () => pickedRef.current,
    (ids) => {
      pickedRef.current = ids
      setPicked(ids)
    },
  )
  return (
    <>
      <p>{tags.data ? 'Tags loaded' : 'Loading'}</p>
      <p>Picked: {picked.join(', ')}</p>
      <button type="button" onClick={() => void dropDeletedTags()}>
        Drop deleted tags
      </button>
    </>
  )
}

test('after a reload only the tags still listed stay picked', async () => {
  server.use(tagsListed([tag(1, 'Food'), tag(2, 'Fuel'), tag(3, 'Rent')]))
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PickedTags initial={[1, 2, 3]} />
    </QueryClientProvider>,
  )
  await screen.findByText('Tags loaded')

  server.use(tagsListed([tag(1, 'Food'), tag(3, 'Rent')]))
  await userEvent.click(
    screen.getByRole('button', { name: 'Drop deleted tags' }),
  )

  expect(await screen.findByText('Picked: 1, 3')).toBeInTheDocument()
})
