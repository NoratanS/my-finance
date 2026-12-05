// The boards' floating surface over the page (toolbar, popover, toast, menus, pickers); callers add shape, size and padding.
export const floatingClass =
  'border border-white/14 bg-popover shadow-[0_16px_48px_rgba(0,0,0,0.55)]'

// A multi-select option in a picker: its tinted fill means chosen.
export const tagOptionClass =
  'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] border-0 bg-transparent px-3 text-left text-text hover:bg-white/6 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-selected:bg-accent-tint'
// The arrow keys' highlight: a ring, since a tinted fill already means chosen.
export const activeOptionClass = 'bg-white/6 ring-2 ring-accent/60 ring-inset'
