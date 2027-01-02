// NFD splits accents off (ż → z + ˙), but ł is a letter of its own, so it gets its own map.
export const foldForSearch = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase()

// A search typed into a list's box: case and Polish letters ignored, surrounding spaces too.
export const matchesSearch = (text: string, search: string) =>
  foldForSearch(text).includes(foldForSearch(search.trim()))
