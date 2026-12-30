import { useSuspenseQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/ui/PageHeader'
import { pageHeaderLineClass } from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { AdminSection } from '@/features/settings/AdminSection'
import { AppearanceSection } from '@/features/settings/AppearanceSection'
import { DataSection } from '@/features/settings/DataSection'
import { DeleteAccountSection } from '@/features/settings/DeleteAccountSection'
import { LedgerSection } from '@/features/settings/LedgerSection'
import { PasswordSection } from '@/features/settings/PasswordSection'

export function SettingsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  return (
    <>
      <PageHeader title="Settings" className="flex flex-col gap-1">
        <div className={`${pageHeaderLineClass} max-md:px-1`}>
          {session.email}
        </div>
      </PageHeader>
      {/* The desktop board's 760 column; the tablet board's cards fill the width (786 at 834). */}
      <div className="flex flex-col gap-6 lg:max-w-190">
        <LedgerSection
          currency={session.currency}
          locked={session.currency_locked}
          timeZone={session.time_zone}
        />
        <AppearanceSection accent={session.accent} />
        <PasswordSection email={session.email} />
        <DataSection locked={session.currency_locked} />
        {session.admin ? <AdminSection /> : <DeleteAccountSection />}
      </div>
    </>
  )
}
