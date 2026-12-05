// Nearest whole percent, held at 99 below the limit, so "100% used" never sits beside money left.
export function percentUsed(spent: number, limit: number) {
  const percent = Math.round((spent / limit) * 100)
  return spent < limit ? Math.min(percent, 99) : percent
}
