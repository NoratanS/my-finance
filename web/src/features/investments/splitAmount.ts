// Largest remainder, breaking ties in row order. Value × value can exceed Number.MAX_SAFE_INTEGER.
export function splitAmount(amount: number, weights: number[]) {
  const total = BigInt(weights.reduce((sum, w) => sum + w, 0))
  if (!total) return weights.map(() => 0)
  const products = weights.map((weight) => BigInt(amount) * BigInt(weight))
  const parts = products.map((product) => Number(product / total))
  const left = amount - parts.reduce((sum, n) => sum + n, 0)
  const order = products
    .map((product, i) => ({ i, remainder: Number(product % total) }))
    .sort((a, b) => b.remainder - a.remainder)
  const extra = new Set(order.slice(0, left).map((row) => row.i))
  return parts.map((part, i) => part + Number(extra.has(i)))
}
