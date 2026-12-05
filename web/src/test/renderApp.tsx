import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { createAppRouter } from '@/appRouter'

// The real routes and query client, in memory at `path`.
export function renderApp(path: string) {
  const { queryClient, router } = createAppRouter((routes) =>
    createMemoryRouter(routes, { initialEntries: [path] }),
  )
  // The app's retry rule stays, without its backoff, so a 5xx path costs no seconds.
  queryClient.setDefaultOptions({
    ...queryClient.getDefaultOptions(),
    queries: { ...queryClient.getDefaultOptions().queries, retryDelay: 0 },
  })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { queryClient, router, user }
}
