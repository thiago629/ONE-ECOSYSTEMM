import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { answerFrom, classify, evaluate, splitSteps, understand } from '../src/index.ts';

const read = (name: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, `../data/${name}.json`), 'utf8')) as Record<
    string,
    string[]
  >;
const now = new Date('2027-01-10T10:00:00Z'); // domingo
const slots = (text: string) => understand(text, now).slots;

test('acierta al menos el 85 % de frases que no ha visto nunca', () => {
  const [seen, unseen] = [read('entrenamiento'), read('evaluacion')];
  const known = new Set(Object.values(seen).flat());
  for (const phrase of Object.values(unseen).flat())
    assert.ok(!known.has(phrase), `repetida: ${phrase}`);
  const result = evaluate(unseen);
  assert.ok(result.accuracy >= 0.85, JSON.stringify(result));
});

test('reconoce fechas, horas e importes en español', () => {
  assert.equal(slots('crea una tarea para pedir ruedas mañana').day, '2027-01-11');
  assert.equal(slots('recuérdame llamar a Marta el viernes').day, '2027-01-15');
  assert.equal(slots('tarea revisar el 3 de marzo').day, '2027-03-03');
  assert.equal(slots('tarea revisar el 5/1').day, '2028-01-05');
  assert.equal(slots('tarea en 3 días').day, '2027-01-13');
  assert.equal(slots('tarea imposible el 31 de febrero').day, undefined);
  assert.equal(slots('reunión mañana a las 5 de la tarde').time, '17:00');
  assert.equal(slots('reunión mañana a las 10:30').time, '10:30');
  assert.equal(slots('reunión a las 99').time, undefined);
  assert.equal(slots('gasto de 1.250,50 € en alquiler').cents, 125_050);
  assert.equal(slots('gasto de 9.99 euros').cents, 999);
  assert.equal(slots('sin importe').cents, undefined);
});

test('saca un título limpio, sin la orden ni la fecha', () => {
  const title = (text: string) => understand(text, now).title;
  assert.equal(title('crea una tarea para llamar al proveedor mañana'), 'Llamar al proveedor');
  assert.equal(title('agenda una reunión con Marta mañana a las 10'), 'Reunión con Marta');
  assert.equal(title('añade un cliente llamado Ana Ruiz'), 'Ana Ruiz');
  assert.equal(title('he gastado 35 € en gasolina'), 'Gasolina');
  assert.equal(title('recuerda que cerramos los domingos'), 'Cerramos los domingos');
});

test('separa varias órdenes, pero no una frase con «y»', () => {
  assert.equal(splitSteps('crea una tarea pedir ruedas y apunta un gasto de 20 euros').length, 2);
  assert.equal(splitSteps('crea una tarea comprar tornillos y tuercas').length, 1);
});

test('duda ante lo que no conoce', () => {
  assert.ok(classify('xk qwz plof').confidence < 0.35);
});

test('responde con frases de las fuentes y calla si no consta', () => {
  const sources = [
    {
      title: 'Garantía',
      body: 'La garantía dura tres meses. El plazo empieza al entregar.',
      href: 'a',
    },
    { title: 'Horario', body: 'El taller abre a las nueve.', href: 'b' },
  ];
  const found = answerFrom('¿Cuánto dura la garantía?', sources);
  assert.equal(found?.text, 'La garantía dura tres meses.');
  assert.equal(found?.source.href, 'a');
  assert.equal(answerFrom('¿Cuál es la capital de Francia?', sources), null);
  assert.equal(answerFrom('¿y?', sources), null);
});

test('las palabras genéricas de la pregunta («día», «hora») no impiden encontrar la respuesta', () => {
  const sources = [{ title: 'Tu memoria', body: 'Cerramos los domingos', href: '#/memoria' }];
  assert.equal(answerFrom('¿qué día cerramos?', sources)?.text, 'Cerramos los domingos');
  assert.equal(answerFrom('¿qué día es la feria?', sources), null);
  assert.equal(answerFrom('¿qué día?', sources), null);
});
