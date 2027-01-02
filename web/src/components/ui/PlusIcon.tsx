// The boards' plus for adding something; the button around it carries the name.
export function PlusIcon({
  size = 14,
  className,
}: {
  size?: number
  className?: string
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className={className}
    >
      <path d="M7 2v10M2 7h10" />
    </svg>
  )
}
