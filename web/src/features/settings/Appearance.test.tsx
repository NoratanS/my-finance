import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { type Problem, type Session, signedInAs } from '@/test/sessionHandlers'

const session: Session = {
  id: 1,
  email: 'marta@example.com',
  admin: false,
  currency: 'PLN',
  currency_locked: false,
  time_zone: 'Europe/Warsaw',
  accent: '#7fb0ff',
}
const fill = (element: HTMLElement) =>
  element.style.getPropertyValue('--color-accent-fill')
const form = () => screen.findByRole('form', { name: 'Leading colour' })
const saving = (sent: unknown[]) =>
  http.patch('/api/account', async ({ request }) => {
    const body = (await request.json()) as { accent: string }
    sent.push(body)
    return HttpResponse.json<Session>({ ...session, ...body })
  })

test('picking phthalo green previews it everywhere, and Save keeps it', async () => {
  const sent: unknown[] = []
  server.use(signedInAs(), saving(sent))
  const { user } = renderApp('/settings')
  const colour = within(await form())
  expect(colour.getByRole('radio', { name: 'Blue' })).toBeChecked()

  await user.click(colour.getByRole('radio', { name: 'Phthalo green' }))
  expect(fill(document.body)).toBe('#027363')
  expect(fill(document.documentElement)).toBe('#7fb0ff')
  expect(colour.getByText('This is a preview. Save to keep it.')).toBeVisible()
  await user.click(colour.getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(fill(document.documentElement)).toBe('#027363')
  })
  expect(sent).toEqual([{ accent: '#027363' }])
  expect(colour.queryByText(/This is a preview/)).not.toBeInTheDocument()
})

test('leaving without saving goes back to the saved colour', async () => {
  server.use(signedInAs())
  const { user } = renderApp('/settings')
  const colour = within(await form())
  await user.click(colour.getByRole('radio', { name: 'Phthalo green' }))

  const [tags] = screen.getAllByRole('link', { name: 'Tags' })
  if (!tags) throw new Error('no Tags link')
  await user.click(tags)

  await waitFor(() => {
    expect(fill(document.body)).toBe('')
  })
  expect(fill(document.documentElement)).toBe('#7fb0ff')
})

test('a colour of your own is picked, kept while a preset is tried, and saved', async () => {
  const sent: unknown[] = []
  server.use(signedInAs(), saving(sent))
  const { user } = renderApp('/settings')
  const colour = within(await form())
  expect(colour.queryByLabelText(/Pick a colour/)).not.toBeInTheDocument()

  await user.click(colour.getByRole('radio', { name: 'Your own' }))
  // userEvent can't drive a colour input.
  fireEvent.input(colour.getByLabelText(/Pick a colour/), {
    target: { value: '#c2410c' },
  })
  await user.click(colour.getByRole('radio', { name: 'Blue' }))
  await user.click(colour.getByRole('radio', { name: 'Your own' }))
  expect(fill(document.body)).toBe('#c2410c')
  await user.click(colour.getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(sent).toEqual([{ accent: '#c2410c' }])
  })
})

test('a saved colour of your own comes back selected', async () => {
  server.use(signedInAs({ accent: '#c2410c' }))
  renderApp('/settings')

  const colour = within(await form())

  expect(colour.getByRole('radio', { name: 'Your own' })).toBeChecked()
  expect(colour.getByLabelText(/Pick a colour/)).toHaveValue('#c2410c')
  expect(fill(document.documentElement)).toBe('#c2410c')
})

test('a save that fails says so and keeps the preview', async () => {
  server.use(
    signedInAs(),
    http.patch('/api/account', () =>
      HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Something broke', status: 500 },
        { status: 500 },
      ),
    ),
  )
  const { user } = renderApp('/settings')
  const colour = within(await form())
  await user.click(colour.getByRole('radio', { name: 'Phthalo green' }))
  await user.click(colour.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t save the colour. Try again.',
  )
  expect(fill(document.body)).toBe('#027363')
})
