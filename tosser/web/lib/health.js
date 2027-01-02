// Who has checked in lately, and the one message sent when somebody goes quiet.
import { readJson, write } from './store.js';

export const MACHINES = { mac: 'MacBook', pc: 'mini PC' };
const QUIET_MS = 3 * 86400000;

const ADVICE = {
  mac: 'Open the MacBook and leave it online for a few minutes.',
  pc: 'Check it is switched on and online, then restart it.',
  diary: 'Your diary link may have changed. It needs pasting into Vercel again.',
  inbox: 'Some photos sent from the web page could not be filed.',
};

export async function lastSeen() {
  const out = {};
  for (const m of Object.keys(MACHINES)) out[m] = (await readJson(`status/${m}.json`))?.at || null;
  return out;
}

export const checkIn = (machine) =>
  write(`status/${machine}.json`, JSON.stringify({ at: Date.now() }), 'application/json');

/** Only a machine that has worked before can go quiet. */
export const quiet = (seen, now = Date.now()) =>
  Object.keys(MACHINES).filter((m) => seen[m] && now - seen[m] > QUIET_MS);

/** What to say now, given what is wrong and what has already been said. */
export function messageFor(wrong, said) {
  const fresh = wrong.filter((w) => !said.includes(w));
  if (!fresh.length) return null;
  return ['Tosser needs a hand. No photos are lost.', ...fresh.map((w) =>
    (MACHINES[w] ? `The ${MACHINES[w]} has been quiet for 3 days. ${ADVICE[w]}` : ADVICE[w]))].join(' ');
}

export const alertsReady = () => ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'ALERT_FROM', 'ALERT_TO']
  .every((k) => process.env[k]);

/** ALERT_FROM / ALERT_TO are "+44..." for a text or "whatsapp:+44..." for WhatsApp. */
export async function sendAlert(text) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, ALERT_FROM, ALERT_TO } = process.env;
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}` },
    body: new URLSearchParams({ From: ALERT_FROM, To: ALERT_TO, Body: text }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`The message service answered ${r.status}`);
}
