// The phone sheet's amount fills the screen's width at 52px; a longer figure steps down so its decimals still show
// (999 999 999,99 at 38px fits 358px).
export function phoneAmountSize(typed: string) {
  if (typed.length <= 9) return 'max-md:text-[52px]'
  if (typed.length <= 12) return 'max-md:text-[44px]'
  return 'max-md:text-[38px]'
}
