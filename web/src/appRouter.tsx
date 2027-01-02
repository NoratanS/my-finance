import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { Suspense } from 'react'
import type { ReactNode } from 'react'
import type { DataRouter, RouteObject } from 'react-router'
import { isUnauthorized, isUnreachable } from '@/api/client'
import { leaveEndedSession } from '@/features/auth/leaveEndedSession'
import { requireSession } from '@/features/auth/requireSession'
import { isolateSessions, sessionQueries } from '@/features/auth/sessionQueries'
import { AppError } from '@/features/shell/AppError'
import { AppLayout } from '@/features/shell/AppLayout'
import type { EntryOwners } from '@/features/shell/AppLayout'
import { AppLoading } from '@/features/shell/AppLoading'
import { lazyPage } from '@/features/shell/lazyPage'
import type { LazyPage } from '@/features/shell/lazyPage'
import { PageLoadError } from '@/features/shell/PageLoadError'
import { PageLoading } from '@/features/shell/PageLoading'

// Each page is its own chunk, so the shell and sign-in don't download Insights or Settings.
const SignInPage = lazyPage(
  () => import('@/features/auth/SignInPage'),
  'SignInPage',
)
const SignupPage = lazyPage(
  () => import('@/features/signup/SignupPage'),
  'SignupPage',
)
const ResetPasswordPage = lazyPage(
  () => import('@/features/password-reset/ResetPasswordPage'),
  'ResetPasswordPage',
)
const DashboardPage = lazyPage(
  () => import('@/features/dashboard/DashboardPage'),
  'DashboardPage',
)
const TransactionsPage = lazyPage(
  () => import('@/features/transactions/TransactionsPage'),
  'TransactionsPage',
)
const TagsPage = lazyPage(() => import('@/features/tags/TagsPage'), 'TagsPage')
const BudgetsPage = lazyPage(
  () => import('@/features/budgets/BudgetsPage'),
  'BudgetsPage',
)
const InsightsPage = lazyPage(
  () => import('@/features/insights/InsightsPage'),
  'InsightsPage',
)
const SubscriptionsPage = lazyPage(
  () => import('@/features/subscriptions/SubscriptionsPage'),
  'SubscriptionsPage',
)
const InvestmentsPage = lazyPage(
  () => import('@/features/investments/InvestmentsPage'),
  'InvestmentsPage',
)
const InvestmentAccountPage = lazyPage(
  () => import('@/features/investments/InvestmentAccountPage'),
  'InvestmentAccountPage',
)
const SettingsPage = lazyPage(
  () => import('@/features/settings/SettingsPage'),
  'SettingsPage',
)

// A boundary per page, keyed so moving between pages mounts a new one: an existing boundary would hold the last page during the router's transition.
const page = ({ name, Component }: LazyPage, fallback: ReactNode) => (
  <Suspense key={name} fallback={fallback}>
    <Component />
  </Suspense>
)
const signedIn = (Page: LazyPage) => page(Page, <PageLoading />)
// A signed-out page's centred card has no frame to draw ahead of it, and its chunk is a few kB.
const signedOut = (Page: LazyPage) => page(Page, null)

// One factory for the app and its tests; only the router kind (browser or memory) differs.
export function createAppRouter(
  createRouter: (routes: RouteObject[]) => DataRouter,
) {
  const queryClient: QueryClient = new QueryClient({
    // A session that ends mid-use sends the next failing query to sign in.
    queryCache: new QueryCache({
      onError: (error) => {
        if (isUnauthorized(error)) void leaveEndedSession(navigate, queryClient)
      },
    }),
    // A save that meets an ended session does the same; the calls that sign in own their 401.
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!isUnauthorized(error) || mutation.meta?.signsIn) return
        // Returned, so the save's own error handling waits until it has left.
        return leaveEndedSession(navigate, queryClient)
      },
    }),
    defaultOptions: {
      queries: {
        // Only an unreachable API may answer differently on retry; a refusal won't change.
        retry: (failureCount, error) =>
          failureCount < 3 && isUnreachable(error),
      },
      // Offline, a save fails at once and offers Try again. Paused instead, it would hang, and still go through after Cancel.
      mutations: { networkMode: 'always' },
    },
  })

  isolateSessions(queryClient)
  const entryOwners: EntryOwners = new Map()

  // An initial visit without a cookie also gets a 401. Only explain a session we actually had.
  const navigate = (to: string, options: { replace: true; flushSync: true }) =>
    router.navigate(to, {
      ...options,
      state: queryClient.getQueryData(sessionQueries.current().queryKey)
        ? { sessionEnded: true }
        : null,
    })

  const router = createRouter([
    {
      errorElement: (
        <main className="px-6 pt-28 pb-12">
          <PageLoadError />
        </main>
      ),
      children: [
        { path: '/sign-in', element: signedOut(SignInPage) },
        { path: '/signup/:token', element: signedOut(SignupPage) },
        { path: '/reset/:token', element: signedOut(ResetPasswordPage) },
      ],
    },
    {
      path: '/',
      loader: () => requireSession(queryClient),
      element: <AppLayout entryOwners={entryOwners} />,
      errorElement: <AppError />,
      hydrateFallbackElement: <AppLoading />,
      children: [
        {
          // Inside the shell, so a page that didn't load keeps the navigation around it.
          errorElement: <PageLoadError />,
          children: [
            { index: true, element: signedIn(DashboardPage) },
            { path: 'transactions', element: signedIn(TransactionsPage) },
            { path: 'tags', element: signedIn(TagsPage) },
            { path: 'budgets', element: signedIn(BudgetsPage) },
            { path: 'insights', element: signedIn(InsightsPage) },
            { path: 'subscriptions', element: signedIn(SubscriptionsPage) },
            { path: 'investments', element: signedIn(InvestmentsPage) },
            {
              path: 'investments/:id',
              element: signedIn(InvestmentAccountPage),
            },
            { path: 'settings', element: signedIn(SettingsPage) },
          ],
        },
      ],
    },
  ])

  return { queryClient, router }
}
