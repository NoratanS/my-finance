import { useSuspenseQuery } from '@tanstack/react-query'
import { NavLink, useLocation } from 'react-router'
import { floatingClass } from '@/components/ui/floatingStyles'
import { Menu, menuItemClass, menuItemProps } from '@/components/ui/Menu'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { moreIsCurrent, navItems, tabletMore } from '@/features/shell/navItems'
import { UserMenu } from '@/features/shell/UserMenu'

const linkClass =
  'inline-flex min-h-11 items-center rounded-full px-2.5 text-sm font-medium whitespace-nowrap text-text-muted no-underline aria-[current=page]:bg-white/10 aria-[current=page]:font-semibold aria-[current=page]:text-text wide:min-h-9 wide:px-3'

export function TopBar() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const { pathname } = useLocation()
  return (
    <nav
      aria-label="Main"
      className="sticky top-0 z-10 hidden border-b border-divider bg-nav backdrop-blur-[24px] backdrop-saturate-[1.8] glass md:block"
    >
      <div className="mx-auto flex max-w-300 items-center gap-2.5 px-6 py-2 wide:gap-4 wide:px-8 wide:py-3">
        <span className="mr-1 flex-none font-[650] tracking-[-0.01em] whitespace-nowrap wide:mr-2">
          my-finance
        </span>
        {/* Keep the links at full width and truncate a long email. */}
        <div className="flex flex-[1_0_auto] gap-0.5">
          {navItems.map((page) => (
            <NavLink
              key={page.to}
              to={page.to}
              end={page.to !== '/investments'}
              className={`${linkClass} ${page.direct === 'desktop' ? 'max-wide:hidden' : ''}`}
            >
              {page.label}
            </NavLink>
          ))}
          <div className="flex wide:hidden">
            <Menu
              label="More"
              triggerLabel="More"
              current={moreIsCurrent(tabletMore, pathname) ? 'page' : undefined}
              triggerClassName={`${linkClass} cursor-pointer aria-expanded:bg-white/10`}
              trigger="More"
              panelClassName={`absolute top-[calc(100%+8px)] right-0 z-20 w-48 rounded-2xl p-1.5 text-sm ${floatingClass}`}
            >
              {(close) =>
                tabletMore.map((page) => (
                  <NavLink
                    key={page.to}
                    {...menuItemProps}
                    to={page.to}
                    onClick={close}
                    className={`${menuItemClass} text-text aria-[current=page]:bg-white/10`}
                  >
                    <span className="flex text-text-muted [&>svg]:size-5">
                      {page.icon}
                    </span>
                    {page.label}
                  </NavLink>
                ))
              }
            </Menu>
          </div>
        </div>
        <UserMenu email={session.email} />
      </div>
    </nav>
  )
}
