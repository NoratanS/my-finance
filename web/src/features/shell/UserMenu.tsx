import { Link } from 'react-router'
import { Menu, menuItemClass, menuItemProps } from '@/components/ui/Menu'
import { settings } from '@/features/shell/navItems'
import { SignedInAs, SignOutButton } from '@/features/shell/Account'

const itemClass = `${menuItemClass} text-sm text-text hover:text-text disabled:cursor-progress disabled:text-text-muted`

export function UserMenu({ email }: { email: string }) {
  return (
    <Menu
      label="Account"
      triggerLabel={`${email}, account menu`}
      triggerClassName="group box-border inline-flex min-h-11 max-w-60 min-w-35 press cursor-pointer items-center gap-2 rounded-full border border-divider bg-white/6 py-0 pr-3.5 pl-2 text-sm text-text aria-expanded:border-white/18 aria-expanded:bg-white/12 md:max-wide:size-11 md:max-wide:min-w-0 md:max-wide:justify-center md:max-wide:border-white/18 md:max-wide:bg-white/12 md:max-wide:p-0"
      trigger={
        <>
          {/* The initial is drawn by CSS: as text it would be a visible label missing from the name (WCAG 2.5.3). */}
          <span
            aria-hidden="true"
            data-initial={email.charAt(0).toUpperCase()}
            className="inline-flex size-7 flex-none items-center justify-center rounded-full bg-surface-2 text-[13px] font-[650] before:content-[attr(data-initial)] md:max-wide:bg-transparent md:max-wide:text-[0.9375rem]"
          />
          {/* On a tablet, the avatar alone, as the tablet boards draw it; the label still names the email. */}
          <span className="truncate font-semibold md:max-wide:hidden">
            {email}
          </span>
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="flex-none group-aria-expanded:rotate-180 md:max-wide:hidden"
          >
            <path d="M3 4.5 6 7.5 9 4.5" />
          </svg>
        </>
      }
      panelClassName="absolute top-[calc(100%+8px)] right-0 z-20 box-border flex w-[264px] origin-top-right flex-col rounded-2xl border border-white/14 bg-menu p-1.5 text-sm shadow-[0_16px_48px_rgba(0,0,0,0.55)] backdrop-blur-[30px] backdrop-saturate-[1.8] glass-menu"
      header={
        <div className="mb-1.5 flex border-b border-divider px-3 pt-2.5 pb-3">
          <SignedInAs email={email} />
        </div>
      }
    >
      {(close) => (
        <>
          <Link
            {...menuItemProps}
            to={settings.to}
            onClick={close}
            className={itemClass}
          >
            <span className="flex [&>svg]:size-4">{settings.icon}</span>
            {settings.label}
          </Link>
          <SignOutButton {...menuItemProps} className={itemClass} />
        </>
      )}
    </Menu>
  )
}
