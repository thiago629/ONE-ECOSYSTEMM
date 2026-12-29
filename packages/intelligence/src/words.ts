export const plain = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
export const words = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize('NFC')
    .match(/[\p{L}\p{N}]+/gu) ?? [];
/** Raíz aproximada: iguala plurales y género. */
export const stem = (word: string): string => {
  const base = plain(word);
  return base.length <= 3 ? base : base.replace(/(es|s)$/, '').replace(/[aeo]$/, '');
};
const empty = new Set(
  `a al algo como con cual cuales cuando cuanta cuantas cuanto cuantos de del donde e el ella en entre era es esa
   ese eso esta estan este esto fue ha hace hacemos hacer hago hay la las le lo los me mi mis nos o para pero por
   porque que quien quienes se ser si sin sobre son su sus te tiene tenemos tengo tu tus un una unas uno unos y ya yo dia dias fecha hora horas sitio lugar nombre`
    .split(/\s+/)
    .map(stem),
);
/** Raíces con significado, sin palabras vacías. */
export const terms = (text: string): string[] => [
  ...new Set(
    words(text)
      .map(stem)
      .filter((s) => s && !empty.has(s)),
  ),
];
