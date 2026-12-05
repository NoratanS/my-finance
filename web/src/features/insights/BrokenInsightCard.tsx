import { useId } from 'react'

// Until M6-08's fixes: a saved plan naming a deleted tag or group takes the Result card's place and runs nothing.
// StateCard's look, without its logo and h1, which belong to the signed-out pages.
export function BrokenInsightCard() {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      // The Insights card's corners and side padding (insightCardClass), with StateCard's taller padding.
      className="flex flex-col items-center gap-3 rounded-3xl bg-surface px-[20px] py-10 text-center md:px-8"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-13 items-center justify-center rounded-full bg-surface-2 text-text-muted"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M8 2 14.5 13.5h-13L8 2Z" />
          <path d="M8 6.5v3M8 11.6v.1" />
        </svg>
      </span>
      <h2 id={titleId} className="m-0 text-xl font-semibold">
        This insight needs fixing
      </h2>
      <p className="m-0 text-text-muted">A tag or group it uses was deleted.</p>
    </section>
  )
}
