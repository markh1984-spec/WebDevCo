// GET  -> "yes" or "no": is this photo wanted? Nothing but its time and name is sent.
// POST -> the photo itself, checked again, then left for the mini PC.
import { createHash, randomUUID } from 'node:crypto';
import { head, put, BlobNotFoundError } from '@vercel/blob';
import { requestOk } from '../lib/auth.js';
import { autoEvent, markerFor, readTaken } from '../lib/auto.js';
import { photoDetails } from '../src/details.js';

const text = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/plain' } });

async function seen(marker) {
  try { await head(marker); return true; } catch (err) {
    if (err instanceof BlobNotFoundError) return false;
    throw err;
  }
}

async function handle(request, work) {
  if (!requestOk(request)) return text('wrong key', 401);
  const when = readTaken(request.headers.get('x-taken'));
  if (!when) return text('bad date', 400);
  try { return await work(when, markerFor(when.taken, request.headers.get('x-name') || '')); } catch (err) {
    console.error('auto failed:', err.message);
    return text('error', 502);
  }
}

export const GET = (request) => handle(request, async (when, marker) =>
  text(await autoEvent(when) && !await seen(marker) ? 'yes' : 'no'));

export const POST = (request) => handle(request, async (when, marker) => {
  const bytes = Buffer.from(await request.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const heic = bytes.toString('latin1', 4, 8) === 'ftyp';
  if (!jpeg && !heic) return text('not a photo', 415);
  // Location, when the photo carries it, weeds out the ones taken back at home.
  const { gps } = await photoDetails(new Uint8Array(bytes));
  const event = await autoEvent({ ...when, gps });
  if (!event) return text('no');
  if (await seen(marker)) return text('already sent');

  const id = randomUUID();
  const options = { access: 'private', addRandomSuffix: false };
  await put(`inbox/${id}.photo`, bytes, { ...options, contentType: jpeg ? 'image/jpeg' : 'image/heic' });
  await put(`inbox/${id}.json`, JSON.stringify({
    version: 1, id, sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, taken: when.taken,
    event: { place: event.place, date: event.date, group: event.group, publishable: true },
  }), { ...options, contentType: 'application/json' });
  await put(marker, '1', { ...options, allowOverwrite: true, contentType: 'text/plain' });
  return text('sent');
});
