import { openDatabase } from '../src/index.ts';

// Escribe, avisa y se queda abierto hasta que la prueba lo mata.
const db = await openDatabase(process.argv[2]);
await db.system(async (sql) => {
  await sql('CREATE TABLE prueba(x int)');
  await sql('INSERT INTO prueba VALUES (1)');
});
process.send?.('listo');
setInterval(() => {}, 1000);
