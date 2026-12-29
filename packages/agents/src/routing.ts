const skip = new Set(
  'para como cual cuales este esta estos estas todo todos toda todas donde cuando sobre entre desde hasta hacer haz mira revisa comprueba dime quiero necesito favor ahora algo alguna alguno tiene tienen hay los las del una unos unas con por que'.split(
    ' ',
  ),
);
/** Raíz corta de cada palabra: «citas» y «cita» cuentan como la misma. */
const roots = (text: string): Set<string> =>
  new Set(
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 3 && !skip.has(word))
      .map((word) => word.replace(/e?s$/, '').slice(0, 6)),
  );

/** El que más palabras comparte. Con menos de `min`, nadie: es mejor decirlo que adivinar. */
export function matches<T>(
  request: string,
  options: { item: T; words: string; name: string }[],
  min: number,
): T | null {
  const wanted = roots(request);
  let best: { item: T; score: number } | null = null;
  for (const { item, words, name } of options) {
    const known = roots(words);
    const title = roots(name);
    let score = 0;
    for (const root of wanted) score += (known.has(root) ? 1 : 0) + (title.has(root) ? 1 : 0);
    if (score >= min && score > (best?.score ?? 0)) best = { item, score };
  }
  return best?.item ?? null;
}

export function researchTopic(request: string): string | null {
  const [, topic] =
    /^\s*(?:investiga|busca (?:en internet|informaci[oó]n(?: sobre| de)?)|qu[eé] se sabe de)\s+(?:sobre\s+)?(.+)$/i.exec(
      request,
    ) ?? [];
  return topic?.trim() ?? null;
}
