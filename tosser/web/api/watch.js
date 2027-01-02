// Vercel runs this every morning. It tidies up, and speaks only when something
// new is wrong: one message per problem, then silence until it recovers.
import { json } from '../lib/auth.js';
import { feedTexts } from '../lib/diary.js';
import { alertsReady, lastSeen, messageFor, quiet, sendAlert } from '../lib/health.js';
import { sweep } from '../lib/inbox.js';
import { readJson, write } from '../lib/store.js';

export async function GET(request) {
  const secret = process.env.CRON_SECRET || '';
  if (secret.length < 16 || request.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'No' }, 401);
  const wrong = quiet(await lastSeen());
  if (await sweep()) wrong.push('inbox');
  try { await feedTexts(); } catch { wrong.push('diary'); }

  const said = (await readJson('status/said.json')) || [];
  const text = messageFor(wrong, said);
  if (text && !alertsReady()) {
    console.error('Alerts are not set up. Would have said:', text);
    return json({ wrong, sent: false });
  }
  if (text) await sendAlert(text); // if this throws, it is not recorded, so tomorrow tries again
  if (JSON.stringify(said) !== JSON.stringify(wrong)) await write('status/said.json', JSON.stringify(wrong), 'application/json');
  return json({ wrong, sent: Boolean(text) });
}
