// Which list the page shows, kept in the address so a reload keeps it: Current unless `?list=cancelled` (grilling 59).
export type ShownList = 'current' | 'cancelled'

export const readShownList = (search: URLSearchParams): ShownList =>
  search.get('list') === 'cancelled' ? 'cancelled' : 'current'

// Current is the default, so it leaves the address bare.
export const shownListSearch = (list: ShownList) =>
  list === 'cancelled' ? '?list=cancelled' : ''
