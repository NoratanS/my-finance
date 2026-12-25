export type DirtyFields<T> = Partial<Record<keyof T, unknown>>

// Pick from the validated values, so a dirty amount is sent in minor units and a tag list as a whole.
export function changedFields<T extends object>(
  values: T,
  dirty: DirtyFields<T>,
): Partial<T> {
  const changes: Partial<T> = {}
  for (const key in values) {
    if (dirty[key]) changes[key] = values[key]
  }
  return changes
}
