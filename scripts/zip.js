// Packs the built game into dist/biplanes-2026-v<version>.zip for a release.
// A tiny zip writer (deflate, no dependencies), so it works the same on every OS.
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
const folder = `biplanes-2026-v${version}/`;
const files = [
  ['index.html', root + 'dist/index.html'],
  ['manifest.webmanifest', root + 'dist/manifest.webmanifest'],
  ...['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'favicon.png'].map((f) => ['icons/' + f, root + 'dist/icons/' + f]),
  ['README.md', root + 'README.md'],
];

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};

const now = new Date();
const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

const locals = [], centrals = [];
let offset = 0;
for (const [name, path] of files) {
  const data = readFileSync(path);
  const packed = deflateRawSync(data, { level: 9 });
  const fname = Buffer.from(folder + name);
  const crc = crc32(data);
  const head = Buffer.alloc(30);
  head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6);
  head.writeUInt16LE(8, 8); head.writeUInt16LE(dosTime, 10); head.writeUInt16LE(dosDate, 12);
  head.writeUInt32LE(crc, 14); head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22);
  head.writeUInt16LE(fname.length, 26); head.writeUInt16LE(0, 28);
  locals.push(head, fname, packed);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
  cen.writeUInt16LE(8, 10); cen.writeUInt16LE(dosTime, 12); cen.writeUInt16LE(dosDate, 14);
  cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(packed.length, 20); cen.writeUInt32LE(data.length, 24);
  cen.writeUInt16LE(fname.length, 28); cen.writeUInt32LE(offset, 42);
  centrals.push(cen, fname);
  offset += head.length + fname.length + packed.length;
}
const cenSize = centrals.reduce((n, b) => n + b.length, 0);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);

const out = `dist/biplanes-2026-v${version}.zip`;
const zip = Buffer.concat([...locals, ...centrals, end]);
writeFileSync(root + out, zip);
console.log(`${out}  ${(zip.length / 1024).toFixed(1)} KB`);
