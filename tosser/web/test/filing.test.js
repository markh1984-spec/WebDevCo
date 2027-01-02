import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { cleanJpeg, fileNameFor, folderFor, mayAutoPublish, safeName } from '../lib/filing.js';

const pub = { place: 'The Test Tavern', date: '2026-12-30', group: 'Pub Champions', publishable: true };

test('photos come out upright with nothing hidden inside', async () => {
  const raw = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#c33' } })
    .withExif({ IFD0: { Make: 'Apple' }, IFD3: { GPSLatitudeRef: 'N' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  assert.ok(raw.includes('Apple'));
  const meta = await sharp(await cleanJpeg(raw)).metadata();
  assert.equal(meta.exif, undefined);
  assert.deepEqual([meta.width, meta.height], [20, 40]);
});
test('folders and names', () => {
  assert.equal(folderFor({ event: pub }), 'Ready/Pub Champions/The Test Tavern/2026-12-30');
  assert.match(folderFor({ event: { ...pub, publishable: false } }), /^Private/);
  assert.match(folderFor({ event: { ...pub, publishable: 'true' } }), /^Private/);
  assert.equal(folderFor({ event: null, taken: '2026:12:30 20:15:00' }), 'Unsorted/2026-12-30');
  assert.match(fileNameFor('2026:12:30 20:15:00', Buffer.from('x')), /^2026-12-30_201500_[0-9a-f]{12}\.jpg$/);
});
test('names are safe on Windows', () => {
  assert.equal(safeName('..\\..\\Windows'), 'Windows');
  assert.equal(safeName('CON'), 'CON_');
  assert.equal(safeName('A/B: "C"?'), 'A B C');
  assert.equal(safeName('...'), 'Unnamed');
});
test('auto-publish stays off without a child check', async () => {
  const on = { autoPublish: true };
  assert.equal(await mayAutoPublish({ event: pub }, null, on), false);
  assert.equal(await mayAutoPublish({ event: pub }, null, on, async () => 'possible'), false);
  assert.equal(await mayAutoPublish({ event: pub }, null, on, async () => { throw new Error(); }), false);
  assert.equal(await mayAutoPublish({ event: pub }, null, {}, async () => 'none'), false);
});
