// GET: when each machine last worked. POST {"from":"mac"|"pc"}: "I'm fine".
import { requestOk, json } from '../lib/auth.js';
import { MACHINES, alertsReady, checkIn, lastSeen } from '../lib/health.js';

export async function GET(request) {
  if (!requestOk(request)) return json({ error: 'Wrong key' }, 401);
  return json({ seen: await lastSeen(), alerts: alertsReady() });
}

export async function POST(request) {
  if (!requestOk(request)) return json({ error: 'Wrong key' }, 401);
  const { from } = await request.json().catch(() => ({}));
  if (!Object.hasOwn(MACHINES, from || '')) return json({ error: 'Who?' }, 400);
  await checkIn(from);
  return json({ ok: true });
}
