// Photos sent from the web page wait in inbox/ for a moment, then move to photos/.
import { del } from '@vercel/blob';
import { sha256 } from './filing.js';
import { everything, keep, read, readJson } from './store.js';

const ID = /^[0-9a-f-]{36}$/;
const ABANDONED_MS = 3 * 86400000;

export async function fileOne(id) {
  if (!ID.test(id || '')) throw new Error('Bad id');
  const note = `inbox/${id}.json`;
  const photo = `inbox/${id}.photo`;
  const details = await readJson(note);
  if (!details) return false; // already filed
  const raw = await read(photo);
  if (!raw || raw.length !== details.size || sha256(raw) !== details.sha256) throw new Error('Photo did not arrive intact');
  await keep(raw, details);
  await del([photo, note]);
  return true;
}

/** Finish anything left behind, and clear half-sent uploads the phone never counted as sent. */
export async function sweep() {
  const waiting = await everything('inbox/');
  const notes = waiting.filter((b) => b.pathname.endsWith('.json')).map((b) => b.pathname.slice(6, -5));
  let stuck = 0;
  for (const id of notes) try { await fileOne(id); } catch { stuck += 1; }
  const old = waiting.filter((b) => b.pathname.endsWith('.photo') && !notes.includes(b.pathname.slice(6, -6))
    && Date.now() - new Date(b.uploadedAt) > ABANDONED_MS).map((b) => b.pathname);
  if (old.length) await del(old);
  return stuck;
}
