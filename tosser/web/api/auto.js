// GET  ?days=30 -> when the listed events were, so the Mac can choose photos itself.
// POST -> one photo from one of them, checked again here, cleaned and kept.
import { requestOk, json } from '../lib/auth.js';
import { autoEvent, markerFor, takenAt, windows } from '../lib/auto.js';
import { exists, keep, write } from '../lib/store.js';

export async function GET(request) {
  if (!requestOk(request)) return json({ error: 'Wrong key' }, 401);
  const days = Math.min(Math.max(Number(new URL(request.url).searchParams.get('days')) || 30, 1), 90);
  try { return json({ windows: await windows(days) }); } catch (err) {
    console.error('windows failed:', err.message);
    return json({ error: 'Could not read the diary' }, 502);
  }
}

export async function POST(request) {
  if (!requestOk(request)) return json({ error: 'Wrong key' }, 401);
  const h = request.headers;
  const ms = Number(h.get('x-taken-ms') || NaN);
  const ref = h.get('x-ref');
  if (!Number.isFinite(ms) || !ref) return json({ error: 'Bad request' }, 400);
  const [lat, lon] = (h.get('x-gps') || '').split(',').map(Number);
  const gps = h.get('x-gps') && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
  try {
    const marker = markerFor(ref);
    if (await exists(marker)) return json({ result: 'already' });
    const event = await autoEvent(ms, gps);
    if (!event) return json({ result: 'no' });
    const raw = Buffer.from(await request.arrayBuffer());
    if (raw[0] !== 0xff || raw[1] !== 0xd8) return json({ error: 'Not a photo' }, 415);
    await keep(raw, { event, taken: takenAt(ms) });
    await write(marker, '1', 'text/plain');
    return json({ result: 'kept' });
  } catch (err) {
    console.error('auto failed:', err.message);
    return json({ error: 'Could not keep that photo' }, 502);
  }
}
