// The web page calls this once a photo has arrived, to clean it and keep it.
import { requestOk, json } from '../lib/auth.js';
import { fileOne } from '../lib/inbox.js';

export async function POST(request) {
  if (!requestOk(request)) return json({ error: 'Wrong key' }, 401);
  try {
    const { id } = await request.json();
    await fileOne(id);
    return json({ ok: true });
  } catch (err) {
    console.error('filing failed:', err.message);
    return json({ error: 'Could not file that photo' }, 502);
  }
}
