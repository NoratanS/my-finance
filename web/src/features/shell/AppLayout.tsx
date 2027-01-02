import { useSuspenseQuery } from '@tanstack/react-query'
import { Fragment, useLayoutEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { identifyAccount } from '@/api/client'
import { Toast } from '@/components/ui/Toast'
import { useSessionChanges } from '@/features/auth/sessionChanges'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { PhoneTabBar } from '@/features/shell/PhoneTabBar'
import { TopBar } from '@/features/shell/TopBar'
import { usePaintAccent } from '@/lib/accent'
import { useToday } from '@/lib/useToday'

// Which account each history entry was shown to. Entries outlive a sign-out, and hold search text in their address.
export type EntryOwners = Map<string, number>

export function AppLayout({ entryOwners }: { entryOwners: EntryOwners }) {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  useLayoutEffect(() => identifyAccount(session.id), [session.id])
  usePaintAccent('documentElement', session.accent)
  const { changed, dismiss } = useSessionChanges()
  const today = useToday(session.time_zone)
  const location = useLocation()
  const { key, pathname, search } = location
  const state: unknown = location.state
  const owner = entryOwners.get(key)
  const inherited =
    owner !== undefined && owner !== session.id && (search !== '' || !!state)
  useLayoutEffect(() => {
    if (!inherited) entryOwners.set(key, session.id)
  }, [entryOwners, inherited, key, session.id])
  if (inherited) return <Navigate to={pathname} replace />
  return (
    <Fragment key={session.id}>
      <TopBar />
      {/* On a phone the padding clears the fixed header bar (57px, then the boards' 12px) and tab bar, the home indicator and the notch. */}
      <main className="mx-auto box-border flex max-w-300 flex-col gap-6 pt-[calc(69px+env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] md:px-6 md:pt-10 md:pb-16 lg:px-8">
        <Outlet context={today} />
      </main>
      <PhoneTabBar />
      {changed && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-6">
          <Toast
            failed
            title="The signed-in account changed. Nothing was saved."
            onDismiss={dismiss}
          />
        </div>
      )}
    </Fragment>
  )
}
