import { upload } from '@vercel/blob/client';
import { photoDetails } from './details.js';

const $ = (id) => document.getElementById(id);
const say = (text) => { $('status').textContent = text; };
const plural = (n) => `${n} photo${n === 1 ? '' : 's'}`;
const UNSORTED = 'unsorted';

let key = new URLSearchParams(location.hash.slice(1)).get('key') || localStorage.getItem('photoKey') || '';
let photos = [];  // { file, taken, offset, gps, url, group, sent }
let groups = [];  // { choice, sure, why, photos }
let events = [];
let sending = false;

const ago = (ms) => {
  if (!ms) return 'not set up yet';
  const h = Math.floor((Date.now() - ms) / 3600000);
  return h < 1 ? 'working' : h < 48 ? `last seen ${h} hour${h === 1 ? '' : 's'} ago` : `last seen ${Math.floor(h / 24)} days ago`;
};

async function showHealth() {
  try {
    const r = await fetch('/api/status', { headers: { 'x-photo-key': key } });
    if (!r.ok) return;
    const { seen } = await r.json();
    $('health').textContent = `MacBook: ${ago(seen.mac)}. Mini PC: ${ago(seen.pc)}.`;
  } catch { /* only a nicety */ }
}

function showStart() {
  if (key) showHealth();
  if (key) localStorage.setItem('photoKey', key);
  $('login').hidden = Boolean(key);
  $('pick').hidden = !key;
}

function wrongKey() {
  key = '';
  localStorage.removeItem('photoKey');
  history.replaceState(null, '', location.pathname);
  showStart();
  say('That key was not accepted. Please enter it again.');
}

$('login').addEventListener('submit', (e) => {
  e.preventDefault();
  key = $('key').value.trim();
  showStart();
  say('');
});

async function readDetails(file) {
  const details = await photoDetails(new Uint8Array(await file.arrayBuffer()));
  return { file, url: URL.createObjectURL(file), ...details };
}

$('files').addEventListener('change', async () => {
  const files = [...$('files').files];
  $('files').value = '';
  if (!files.length || sending) return;
  photos.forEach((p) => URL.revokeObjectURL(p.url));
  groups = [];
  draw();
  say(`Reading ${plural(files.length)}…`);
  photos = [];
  for (const f of files) photos.push(await readDetails(f)); // one at a time: kind to phone memory

  say('Checking your diary…');
  let matches;
  try {
    const r = await fetch('/api/match', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-photo-key': key },
      body: JSON.stringify({ photos: photos.map(({ taken, offset, gps }) => ({ taken, offset, gps })) }),
    });
    if (r.status === 401) return wrongKey();
    if (!r.ok) throw new Error();
    ({ matches, events } = await r.json());
    say('');
  } catch {
    events = [];
    matches = photos.map(() => ({ event: null, sure: false, why: 'Diary not checked' }));
    say('I couldn’t read the diary. You can still send these as unsorted, or choose them again to retry.');
  }
  const byKey = new Map();
  photos.forEach((p, i) => {
    const m = matches[i];
    const choice = m.event ? m.event.id : UNSORTED;
    const k = `${choice}|${m.sure}|${m.why}`;
    if (!byKey.has(k)) byKey.set(k, { choice, sure: m.sure, why: m.why, photos: [] });
    byKey.get(k).photos.push(p);
  });
  groups = [...byKey.values()];
  draw();
});

const day = (e) => new Date(`${e.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

function draw() {
  $('groups').replaceChildren(...groups.map((g, i) => {
    const e = events.find((x) => x.id === g.choice);
    const card = el('article', '', 'group');
    card.append(el('h2', e ? e.place : 'Unsorted'));
    card.append(el('p', e
      ? `${plural(g.photos.length)} · ${day(e)}${e.allDay ? '' : `, ${clock(e.start)}–${clock(e.end)}`} · ${e.publishable ? e.group : 'Private, never published'}`
      : plural(g.photos.length), 'note'));
    if (!g.sure) card.append(el('p', `${g.why}. Please check.`, 'check'));
    const thumbs = el('div', '', 'thumbs');
    g.photos.slice(0, 12).forEach((p) => { const im = el('img'); im.src = p.url; im.alt = ''; thumbs.append(im); });
    card.append(thumbs);
    const label = el('label', 'Event');
    const select = el('select');
    select.id = `event-${i}`;
    select.disabled = sending;
    label.htmlFor = select.id;
    events.forEach((x) => select.append(new Option(`${day(x)} ${x.place}`, x.id)));
    select.append(new Option('Unsorted', UNSORTED));
    select.value = g.choice;
    select.addEventListener('change', () => { g.choice = select.value; g.sure = true; draw(); });
    card.append(label, select);
    return card;
  }));
  const left = groups.flatMap((g) => g.photos).filter((p) => !p.sent).length;
  $('send').hidden = !left;
  $('send').disabled = sending;
  if (!sending) $('send').textContent = `Toss ${plural(left)}`;
}

const sha256 = async (file) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

async function sendOne(p, event) {
  const id = crypto.randomUUID();
  const options = { access: 'private', handleUploadUrl: '/api/upload', clientPayload: key };
  const details = {
    version: 1, id, sha256: await sha256(p.file), size: p.file.size, taken: p.taken,
    event: event ? { place: event.place, date: event.date, group: event.group, publishable: event.publishable } : null,
  };
  await upload(`inbox/${id}.photo`, p.file, { ...options, contentType: p.file.type || 'image/jpeg' });
  await upload(`inbox/${id}.json`, new Blob([JSON.stringify(details)], { type: 'application/json' }), { ...options, contentType: 'application/json' });
  // If this last step fails the photo is still safe: the morning tidy-up files it.
  await fetch('/api/file', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-photo-key': key }, body: JSON.stringify({ id }),
  }).catch(() => {});
}

$('send').addEventListener('click', async () => {
  sending = true;
  draw();
  const queue = groups.flatMap((g) => g.photos.filter((p) => !p.sent)
    .map((p) => ({ p, event: events.find((e) => e.id === g.choice) })));
  let done = 0;
  const total = queue.length;
  $('send').textContent = `Tossing 0 of ${total}…`;
  say('Keep this page open until it finishes.');
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      for (let attempt = 1; attempt <= 3 && !job.p.sent; attempt += 1) {
        try { await sendOne(job.p, job.event); job.p.sent = true; done += 1; } catch {
          await new Promise((r) => setTimeout(r, attempt * 1500));
        }
      }
      $('send').textContent = `Tossing ${done} of ${total}…`;
    }
  };
  await Promise.all([worker(), worker()]);
  sending = false;
  if (done === total) {
    groups = [];
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    photos = [];
    say(`${plural(done)} tossed.`);
  } else say(`${done} of ${total} tossed. Tap the button to try the rest again.`);
  draw();
});

showStart();
