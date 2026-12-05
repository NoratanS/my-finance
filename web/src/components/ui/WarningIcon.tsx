// The boards' warning triangle beside an over-the-line word (Over budget, Overdue); never colour alone.
export function WarningIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none"
    >
      <path d="M7 1.75 13 12.25H1L7 1.75Z" />
      <path d="M7 5.75v3M7 10.4v.1" />
    </svg>
  )
}
