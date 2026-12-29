/** Palabras con peso: sin tildes, sin las cortas. */
export const words = (value: string): string[] =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .match(/[\p{L}\p{N}]{4,}/gu) ?? [];
