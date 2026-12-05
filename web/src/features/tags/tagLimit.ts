// GLOSSARY: a transaction carries 0–5 tags; the API holds the same limit, for a save and for a filter.
export const tagLimit = 5

// What a picker says once `limit` tags are chosen.
export const limitReached = (limit: number) =>
  `That’s the limit of ${String(limit)} tags. Remove one to add another.`

export const tagLimitReached = limitReached(tagLimit)
