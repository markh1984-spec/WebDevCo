import assert from 'node:assert/strict';
import test from 'node:test';
import { photoDetails } from '../src/details.js';

/** Minimal big-endian TIFF holding only DateTimeOriginal. */
function tiff(date) {
  const b = Buffer.alloc(64);
  b.write('MM\0*', 0, 'latin1'); b.writeUInt32BE(8, 4);
  b.writeUInt16BE(1, 8); b.writeUInt16BE(0x8769, 10); b.writeUInt16BE(4, 12); b.writeUInt32BE(1, 14); b.writeUInt32BE(26, 18);
  b.writeUInt16BE(1, 26); b.writeUInt16BE(0x9003, 28); b.writeUInt16BE(2, 30); b.writeUInt32BE(20, 32); b.writeUInt32BE(44, 36);
  b.write(date, 44, 'latin1');
  return b;
}

test('finds the time in a HEIC layout the library does not know', async () => {
  const head = Buffer.alloc(60);
  head.writeUInt32BE(52, 0);
  head.write('ftypheic\0\0\0\0mif1MiHBMiHEMiPrmiafheictmapMPrm', 4, 'latin1');
  const file = Buffer.concat([head, Buffer.from('E Exif decoy'), Buffer.from('Exif\0\0', 'latin1'), tiff('2026:12:30 20:15:00')]);
  assert.equal((await photoDetails(new Uint8Array(file))).taken, '2026:12:30 20:15:00');
});
test('a file with no details gives no time', async () => {
  assert.deepEqual(await photoDetails(new Uint8Array(200)), { taken: null, offset: null, gps: null });
});
