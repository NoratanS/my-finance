import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { createAppRouter } from '@/appRouter'

// The real routes and query client, in memory at `path`. A failing query fails at once,
// so an error state shows on its first answer; `retries` keeps the app's retry rule for a test about retrying.
export function renderApp(path: string, { retries = false } = {}) {
  const { queryClient, router } = createAppRouter((routes) =>
    createMemoryRouter(routes, { initialEntries: [path] }),
  )
  const queries = queryClient.getDefaultOptions().queries
  queryClient.setDefaultOptions({
    ...queryClient.getDefaultOptions(),
    // Kept without its backoff, so a retried path costs no seconds.
    queries: retries
      ? { ...queries, retryDelay: 0 }
      : { ...queries, retry: false },
  })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { queryClient, router, user }
}
