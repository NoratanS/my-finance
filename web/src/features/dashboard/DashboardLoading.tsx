const barClass = 'rounded-[7px] bg-white/7'

// The board's skeletons in the cards' shapes, under one busy region; no spinner.
export function DashboardLoading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Loading dashboard</span>
      <div
        aria-hidden="true"
        className="grid grid-cols-2 gap-4 rounded-3xl bg-surface p-5 md:gap-6 md:px-8 md:py-7 xl:grid-cols-[minmax(0,1fr)_180px_180px] xl:items-end xl:gap-x-8"
      >
        <div className="col-span-2 flex flex-col gap-2 xl:col-span-1">
          <span className={`h-3.5 w-28 ${barClass}`} />
          <span className="h-10 w-64 max-w-full rounded-[10px] bg-white/7 md:h-14 md:w-80" />
          <span className={`h-3.5 w-56 max-w-full ${barClass}`} />
        </div>
        {[0, 1].map((side) => (
          <div key={side} className="flex flex-col gap-2">
            <span className={`h-3.5 w-14 ${barClass}`} />
            <span className={`h-5 w-32 max-w-full md:h-8 ${barClass}`} />
          </div>
        ))}
      </div>
      {/* Recent's shape: its title, then a few rows of description, meta and amount. */}
      <div aria-hidden="true" className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[1.4_1_480px] flex-col rounded-3xl bg-surface px-3 pt-5 pb-2 md:px-6 md:pt-6 md:pb-3">
          <span className={`mx-2 mb-4 h-5 w-48 ${barClass}`} />
          {[0, 1, 2, 3].map((line) => (
            <div
              key={line}
              className="flex min-h-11 items-center gap-3.5 border-t border-divider px-2 py-2.5 first-of-type:border-t-0"
            >
              <span className="flex flex-auto flex-col gap-1.5">
                <span className={`h-3.5 w-40 max-w-full ${barClass}`} />
                <span className={`h-3 w-28 max-w-full ${barClass}`} />
              </span>
              <span className={`h-3.5 w-20 ${barClass}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
