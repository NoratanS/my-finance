// The board's skeleton in the "This month" card's shape; no spinner.
export function DashboardLoading() {
  return (
    <section
      aria-busy="true"
      className="grid grid-cols-2 gap-4 rounded-3xl bg-surface p-[20px] md:gap-6 md:px-[32px] md:py-[28px] xl:grid-cols-[minmax(0,1fr)_180px_180px] xl:items-end xl:gap-x-8"
    >
      <span className="sr-only">Loading dashboard</span>
      <div
        aria-hidden="true"
        className="col-span-2 flex flex-col gap-2 xl:col-span-1"
      >
        <span className="h-3.5 w-28 rounded-[7px] bg-white/7" />
        <span className="h-10 w-64 max-w-full rounded-[10px] bg-white/7 md:h-14 md:w-80" />
        <span className="h-3.5 w-56 max-w-full rounded-[7px] bg-white/7" />
      </div>
      {[0, 1].map((side) => (
        <div key={side} aria-hidden="true" className="flex flex-col gap-2">
          <span className="h-3.5 w-14 rounded-[7px] bg-white/7" />
          <span className="h-5 w-32 max-w-full rounded-[7px] bg-white/7 md:h-8" />
        </div>
      ))}
    </section>
  )
}
