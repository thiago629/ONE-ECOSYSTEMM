// Dibuja los iconos PNG de la aplicación. Uso: node apps/portal/icons.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const bars = [
  [22, 13, 20],
  [18, 24, 28],
  [18, 35, 28],
  [22, 46, 20],
];
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
for (const size of [192, 512]) {
  const rows = Buffer.alloc(size * (1 + size * 3));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [u, v] = [(x / size) * 64, (y / size) * 64];
      const bar = bars.some(
        ([left, top, width]) => u >= left && u < left + width && v >= top && v < top + 8,
      );
      rows.set(bar ? [0xff, 0xd2, 0x3f] : [0x0a, 0x5c, 0x55], y * (1 + size * 3) + 1 + x * 3);
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2], 8);
  writeFileSync(
    new URL(`public/icon-${size}.png`, import.meta.url),
    Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(rows)),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}
