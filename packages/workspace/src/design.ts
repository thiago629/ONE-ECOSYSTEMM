import { CoreError, text } from '@one/core';

function rgb(hex: unknown): number[] {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex))
    throw new CoreError('INVALID_INPUT', 'Escribe los colores así: #1a2b3c.');
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
}
function luminance(hex: unknown): number {
  const [r = 0, g = 0, b = 0] = rgb(hex).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Contraste WCAG entre dos colores, de 1 a 21. */
export function contrast(a: unknown, b: unknown): number {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return Math.round(((high + 0.05) / (low + 0.05)) * 100) / 100;
}

const escapeXml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replaceAll('&#38;', '&amp;');

function wrap(value: string, width: number, maxLines: number): string[] {
  const lines = [''];
  for (const word of value.split(/\s+/)) {
    const line = lines.at(-1) ?? '';
    if (line && line.length + word.length + 1 > width) lines.push(word);
    else lines[lines.length - 1] = line ? `${line} ${word}` : word;
  }
  return lines.slice(0, maxLines);
}

export interface Card {
  title: unknown;
  subtitle?: unknown;
  background: unknown;
  color: unknown;
}
/** Pieza cuadrada en SVG. Rechaza combinaciones que no se podrían leer. */
export function renderCard(card: Card): string {
  if (contrast(card.background, card.color) < 4.5)
    throw new CoreError('INVALID_INPUT', 'Esos colores se confunden: elige más contraste.');
  const title = wrap(text(card.title, 'Título', 90), 18, 5);
  const subtitle = wrap(text(card.subtitle ?? '', 'Subtítulo', 140, 0), 42, 4);
  const draw = (lines: string[], y: number, size: number, weight: number) =>
    lines
      .map(
        (l, i) =>
          `<text x="90" y="${y + i * size * 1.15}" font-size="${size}" font-weight="${weight}">${escapeXml(l)}</text>`,
      )
      .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080" font-family="system-ui, sans-serif" fill="${card.color}"><rect width="1080" height="1080" fill="${card.background}"/>${draw(title, 220, 96, 700)}${draw(subtitle, 860, 40, 400)}</svg>`;
}
