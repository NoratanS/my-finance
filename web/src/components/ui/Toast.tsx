import {
  type FocusEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import { floatingClass } from '@/components/ui/floatingStyles'
import { WarningIcon } from '@/components/ui/WarningIcon'

// Long enough to reach Undo (WCAG 2.2.1); held while the pointer is on it, or while the user has focus in it.
const shownFor = 12_000

// The boards' result message: a line, an optional detail, and its actions, leaving on its own.
// The caller places it and gives it a new key per message, which restarts the wait.
export function Toast({
  title,
  detail,
  failed = false,
  children,
  onDismiss,
}: {
  title: string
  detail?: string
  // A refusal or failure: the warning icon, not the tick.
  failed?: boolean
  children?: ReactNode
  onDismiss: () => void
}) {
  // The caller's autoFocus at mount doesn't hold it, or it would never leave; focus the user brings in, or a key pressed in it, does.
  // Apart, so the pointer leaving doesn't release a toast a keyboard user is working in.
  const [hovered, setHovered] = useState(false)
  const [engaged, setEngaged] = useState(false)
  const mounted = useRef(false)
  const held = hovered || engaged
  const dismiss = useEffectEvent(onDismiss)
  useEffect(() => {
    mounted.current = true
  }, [])
  useEffect(() => {
    if (held) return
    const timer = setTimeout(dismiss, shownFor)
    return () => {
      clearTimeout(timer)
    }
  }, [held])
  const release = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setEngaged(false)
  }

  return (
    // The listeners only hold the wait; the keys and presses themselves go to its buttons.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="status"
      onMouseEnter={() => {
        setHovered(true)
      }}
      onMouseLeave={() => {
        setHovered(false)
      }}
      onFocus={() => {
        if (mounted.current) setEngaged(true)
      }}
      onKeyDown={() => {
        setEngaged(true)
      }}
      onBlur={release}
      className={`pointer-events-auto box-border flex w-[440px] max-w-full items-center gap-3.5 rounded-[20px] py-3.5 pr-2 pl-5 ${floatingClass}`}
    >
      {failed ? (
        <span className="flex size-5 flex-none items-center justify-center text-over">
          <WarningIcon size={18} />
        </span>
      ) : (
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="flex-none text-income"
        >
          <circle cx="10" cy="10" r="8" />
          <path d="M6.5 10.5 9 13l4.5-5.5" />
        </svg>
      )}
      <span className="flex min-w-0 flex-auto flex-col">
        <span className="font-semibold">{title}</span>
        {detail && (
          <span className="text-[13px] text-text-muted">{detail}</span>
        )}
      </span>
      {children}
    </div>
  )
}

// A toast's quiet action (Show them) and its main one (Undo).
export const toastLinkClass =
  'min-h-11 press cursor-pointer rounded-full border-0 bg-transparent px-3 text-sm font-semibold text-accent'
export const toastActionClass =
  'min-h-11 press cursor-pointer rounded-full border-0 bg-white/10 px-3.5 text-sm font-semibold text-text'
