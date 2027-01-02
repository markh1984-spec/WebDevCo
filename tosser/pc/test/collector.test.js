import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { collectOnce } from '../collector.js';
import { folderFor, mayAutoPublish, safeName, sha256 } from '../filing.js';

const ID = '11111111-1111-4111-8111-111111111111';
const pub = { place: 'The Test Tavern', date: '2026-12-30', group: 'Pub Champions', publishable: true };

const picture = () => sharp({ create: { width: 40, height: 20, channels: 3, background: '#c33' } })
  .withExif({ IFD0: { Make: 'Apple', Model: 'iPhone' }, IFD3: { GPSLatitudeRef: 'N' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();

function fakeStore(files) {
  return {
    files,
    list: async () => ({ blobs: [...files.keys()].map((pathname) => ({ pathname, uploadedAt: new Date() })), hasMore: false }),
    get: async (p) => (files.has(p) ? { stream: new Blob([files.get(p)]).stream() } : null),
    del: async (ps) => ps.forEach((p) => files.delete(p)),
  };
}
async function run(raw, over = {}) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'photos-'));
  const details = { id: ID, size: raw.length, sha256: sha256(raw), taken: '2026:12:30 20:15:00', event: pub, ...over };
  const store = fakeStore(new Map([[`inbox/${ID}.photo`, raw], [`inbox/${ID}.json`, JSON.stringify(details)]]));
  const filed = await collectOnce({ folder, blobToken: 'x' }, store, async () => {});
  const out = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
    .map((f) => path.join(path.relative(folder, f.parentPath), f.name));
  return { folder, store, filed, out };
}

test('files the photo, strips hidden details, then clears the online copy', async () => {
  const { folder, store, filed, out } = await run(await picture());
  assert.equal(filed, 1);
  assert.equal(store.files.size, 0);
  assert.match(out[0], /^Ready.Pub Champions.The Test Tavern.2026-12-30.2026-12-30_201500_[0-9a-f]{8}\.jpg$/);
  const meta = await sharp(await readFile(path.join(folder, out[0]))).metadata();
  assert.equal(meta.exif, undefined);
  assert.equal(meta.orientation, undefined);
  assert.deepEqual([meta.width, meta.height], [20, 40]);
});
test('a damaged upload is left online and not filed', async () => {
  const { store, filed, out } = await run(await picture(), { sha256: '0'.repeat(64) });
  assert.deepEqual([filed, out.length, store.files.size], [0, 0, 2]);
});
test('an unreadable photo is kept as it came', async () => {
  const { out, filed } = await run(Buffer.from('not a picture'));
  assert.equal(filed, 1);
  assert.match(out[0], /^Could not convert/);
});
test('private and unmatched photos never reach Ready', () => {
  assert.match(folderFor({ event: { ...pub, publishable: false } }), /^Private/);
  assert.match(folderFor({ event: { ...pub, publishable: 'true' } }), /^Private/);
  assert.match(folderFor({ event: null, taken: '2026:12:30 20:15:00' }), /^Unsorted.2026-12-30$/);
});
test('names are safe on Windows', () => {
  assert.equal(safeName('..\\..\\Windows'), 'Windows');
  assert.equal(safeName('CON'), 'CON_');
  assert.equal(safeName('A/B: "C"?'), 'A B C');
  assert.equal(safeName('...'), 'Unnamed');
});
test('auto-publish stays off without a child check', async () => {
  const d = { event: pub };
  assert.equal(await mayAutoPublish(d, null, { autoPublish: true }), false);
  assert.equal(await mayAutoPublish(d, null, { autoPublish: true }, async () => 'possible'), false);
  assert.equal(await mayAutoPublish(d, null, { autoPublish: true }, async () => { throw new Error(); }), false);
  assert.equal(await mayAutoPublish(d, null, { autoPublish: false }, async () => 'none'), false);
});
