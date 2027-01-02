// Read-only: the mini PC lists what is kept and copies down what it lacks.
import { get } from '@vercel/blob';
import { requestOk, json } from '../lib/auth.js';
import { everything } from '../lib/store.js';

export async function GET(request) {
  if (!requestOk(request)) return json({ error: 'Wrong key' }, 401);
  const wanted = new URL(request.url).searchParams.get('path');
  try {
    if (wanted === null) {
      const all = await everything('photos/');
      return json({ photos: all.map((b) => ({ path: b.pathname.slice(7), size: b.size })) });
    }
    if (!/^(Ready|Private|Unsorted)\/.+\.jpg$/.test(wanted) || wanted.split('/').includes('..')) return json({ error: 'No such photo' }, 404);
    const r = await get(`photos/${wanted}`, { access: 'private' });
    if (!r?.stream) return json({ error: 'No such photo' }, 404);
    return new Response(r.stream, { headers: { 'content-type': 'image/jpeg' } });
  } catch (err) {
    console.error('backup failed:', err.message);
    return json({ error: 'Could not read the store' }, 502);
  }
}
