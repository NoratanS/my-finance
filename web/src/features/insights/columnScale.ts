// The column chart's scale, as shares of its height: where the zero line sits, and how tall each column is.
// Every value fits between the largest and the smallest, so a negative column hangs below the line by its own size.
export function columnScale(values: readonly number[]) {
  const top = Math.max(0, ...values)
  const span = top - Math.min(0, ...values)
  if (span === 0) return { zero: 0, heights: values.map(() => 0) }
  return {
    zero: (span - top) / span,
    heights: values.map((value) => Math.abs(value) / span),
  }
}
