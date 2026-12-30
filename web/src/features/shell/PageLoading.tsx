const barClass = 'rounded-[7px] bg-white/7'

// While a page's code arrives: a title and a card in the boards' skeleton tokens, where every page starts.
export function PageLoading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Loading page</span>
      <span
        aria-hidden="true"
        className={`h-6.5 w-40 max-md:hidden md:h-11 md:w-56 ${barClass}`}
      />
      <div aria-hidden="true" className="h-64 rounded-3xl bg-surface" />
    </div>
  )
}
