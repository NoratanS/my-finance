import { useSuspenseQuery } from '@tanstack/react-query'
import { Fragment } from 'react'
import { Outlet } from 'react-router'
import { useSessionChanges } from '@/features/auth/sessionChanges'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { PhoneTabBar } from '@/features/shell/PhoneTabBar'
import { TopBar } from '@/features/shell/TopBar'
import { useToday } from '@/lib/useToday'

export function AppLayout() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  useSessionChanges()
  const today = useToday(session.time_zone)
  return (
    <Fragment key={session.email}>
      <TopBar />
      {/* On a phone the padding clears the fixed header bar (57px, then the boards' 12px) and tab bar, the home indicator and the notch. */}
      <main className="mx-auto box-border flex max-w-300 flex-col gap-6 pt-[calc(69px+env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] md:px-6 md:pt-10 md:pb-16 lg:px-8">
        <Outlet context={today} />
      </main>
      <PhoneTabBar />
    </Fragment>
  )
}
