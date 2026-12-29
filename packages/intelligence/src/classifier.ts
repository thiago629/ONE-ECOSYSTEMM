import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { plain, stem, words } from './words.ts';

/**
 * Clasificador propio (regresión softmax). Aprende al arrancar con las frases de `data/`:
 * no usa ningún modelo externo y nada de lo que se escribe sale del servidor.
 */
type Examples = Record<string, string[]>;

function features(text: string): string[] {
  const list = words(text).slice(0, 60);
  const stems = list.map(stem);
  const found = new Set<string>([`primera:${stems[0]}`]);
  stems.forEach((s, i) => {
    found.add(`p:${s}`);
    found.add(`dos:${s} ${stems[i + 1] ?? '$'}`);
    const padded = `^${plain(list[i] ?? '')}$`;
    for (let at = 0; at + 4 <= padded.length; at++) found.add(`l:${padded.slice(at, at + 4)}`);
  });
  return [...found];
}

function train(examples: Examples, epochs = 60, rate = 1.5) {
  const labels = Object.keys(examples);
  const vocabulary = new Map<string, number>();
  const rows = labels.flatMap((label, target) =>
    (examples[label] ?? []).map((text) => ({
      target,
      ids: features(text).map((f) => {
        const known = vocabulary.get(f) ?? vocabulary.size;
        vocabulary.set(f, known);
        return known;
      }),
    })),
  );
  const weights = labels.map(() => new Float64Array(vocabulary.size));
  const predict = (ids: number[]): number[] => {
    const scale = 1 / Math.sqrt(ids.length || 1);
    const raw = weights.map((w) => ids.reduce((sum, id) => sum + (w[id] ?? 0), 0) * scale);
    const top = Math.max(...raw);
    const powers = raw.map((value) => Math.exp(value - top));
    const total = powers.reduce((a, b) => a + b, 0);
    return powers.map((value) => value / total);
  };
  // Orden fijo y repartido entre clases: el resultado es siempre el mismo.
  rows.sort(
    (a, b) => ((a.ids.length * 31 + a.target * 7) % 17) - ((b.ids.length * 31 + b.target * 7) % 17),
  );
  for (let epoch = 0; epoch < epochs; epoch++) {
    const step = rate / (1 + epoch * 0.05);
    for (const { target, ids } of rows) {
      const scale = step / Math.sqrt(ids.length || 1);
      predict(ids).forEach((p, label) => {
        const change = ((label === target ? 1 : 0) - p) * scale;
        const w = weights[label] as Float64Array;
        for (const id of ids) w[id] = (w[id] ?? 0) * 0.9999 + change;
      });
    }
  }
  return (text: string): { intent: string; confidence: number } => {
    const all = features(text);
    const known = all.flatMap((f) => vocabulary.get(f) ?? []);
    const scores = predict(known);
    const best = scores.indexOf(Math.max(...scores));
    // Si casi nada de la frase le suena, su seguridad baja.
    const familiar = Math.min(1, (known.length / all.length) * 2);
    return { intent: labels[best] ?? 'pregunta', confidence: (scores[best] ?? 0) * familiar };
  };
}

const phrases = (name: string): Examples =>
  JSON.parse(readFileSync(join(import.meta.dirname, `../data/${name}.json`), 'utf8'));
/** Frases con las que aprende y frases apartadas para medir. */
export const datasets = () => ({
  training: phrases('entrenamiento'),
  unseen: phrases('evaluacion'),
});

export const classify = train(phrases('entrenamiento'));

/** Mide el acierto con frases que no se usaron para aprender. */
export function evaluate(examples: Examples) {
  const misses: string[] = [];
  let total = 0;
  for (const [intent, texts] of Object.entries(examples))
    for (const text of texts) {
      total++;
      const guess = classify(text).intent;
      if (guess !== intent) misses.push(`${text} → ${guess} (era ${intent})`);
    }
  return { total, accuracy: (total - misses.length) / total, misses };
}
