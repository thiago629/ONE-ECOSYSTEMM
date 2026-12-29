import { CoreError } from '@one/core';

const invalid = (message: string) => new CoreError('INVALID_INPUT', message);
const magic: [string, string][] = [
  ['89504e470d0a1a0a', 'image/png'],
  ['ffd8ff', 'image/jpeg'],
  ['255044462d', 'application/pdf'],
  ['504b0304', 'application/zip'], // también DOCX, XLSX y PPTX
  ['494433', 'audio/mpeg'],
];

/** Mira el contenido, no la extensión. No sustituye a un antivirus. */
export function detect(data: Buffer): string {
  const head = data.subarray(0, 16).toString('hex');
  if (head.startsWith('4d5a') || head.startsWith('7f454c46'))
    throw invalid('No se admiten programas ejecutables.');
  const known = magic.find(([signature]) => head.startsWith(signature));
  if (known) return known[1];
  const tag = data.toString('latin1', 0, 12);
  if (tag.startsWith('RIFF')) return tag.endsWith('WEBP') ? 'image/webp' : 'audio/wav';
  if (tag.slice(4, 8) === 'ftyp') return 'video/mp4';
  try {
    if (!new TextDecoder('utf-8', { fatal: true }).decode(data).includes('\0')) return 'text/plain';
  } catch {}
  return 'application/octet-stream';
}

export const extractText = (data: Buffer, type: string): string =>
  type === 'text/plain' ? data.toString('utf8').slice(0, 100_000) : '';

function jpegSize(data: Buffer): { width: number; height: number; components: number } {
  let at = 2;
  while (data.readUInt16BE(0) === 0xffd8 && at + 9 < data.length && data[at] === 0xff) {
    const marker = data[at + 1] ?? 0;
    if (marker >= 0xc0 && marker <= 0xc2)
      return {
        height: data.readUInt16BE(at + 5),
        width: data.readUInt16BE(at + 7),
        components: data[at + 9] ?? 3,
      };
    at += 2 + data.readUInt16BE(at + 2);
  }
  throw invalid('Cada página debe ser una imagen JPG.');
}

/** Une páginas escaneadas en un PDF, sin volver a comprimirlas. */
export function imagesToPdf(pages: Buffer[]): Buffer {
  if (pages.length === 0 || pages.length > 50) throw invalid('Añade entre 1 y 50 páginas.');
  const objects: Buffer[] = [];
  const add = (head: string, stream?: Buffer) =>
    objects.push(
      stream
        ? Buffer.concat([
            Buffer.from(`${head.replace('>>', `/Length ${stream.length} >>`)}\nstream\n`, 'latin1'),
            stream,
            Buffer.from('\nendstream'),
          ])
        : Buffer.from(head, 'latin1'),
    );
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  pages.forEach((page, i) => {
    if (page.length < 12) throw invalid('Cada página debe ser una imagen JPG.');
    const { width, height, components } = jpegSize(page);
    const scale = Math.min(595 / width, 842 / height); // cabe en un A4
    const [w, h] = [(width * scale).toFixed(2), (height * scale).toFixed(2)];
    const id = 3 + i * 3;
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /I ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`,
    );
    const space = components === 1 ? 'DeviceGray' : 'DeviceRGB';
    add(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /${space} /BitsPerComponent 8 /Filter /DCTDecode >>`,
      page,
    );
    add('<< >>', Buffer.from(`q ${w} 0 0 ${h} 0 0 cm /I Do Q`));
  });
  const parts = [Buffer.from('%PDF-1.4\n')];
  let offset = parts[0]?.length ?? 0;
  const offsets = objects.map((body, i) => {
    const start = offset;
    const part = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from('\nendobj\n')]);
    parts.push(part);
    offset += part.length;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  const size = objects.length + 1;
  parts.push(
    Buffer.from(
      `xref\n0 ${size}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`,
    ),
  );
  return Buffer.concat(parts);
}
