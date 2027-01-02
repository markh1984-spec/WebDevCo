import { requestOk, json } from '../lib/auth.js';
import { eventsBetween, feedTexts } from '../lib/diary.js';
import { geocode } from '../lib/places.js';
import { matchPhoto, photoMs, rulesFromEnv, summarise } from '../lib/match.js';

const DAY = 86400000;
export async function POST(request) {
  if (!requestOk(request)) return json({ error: 'Wrong key' }, 401);
  const { photos } = await request.json().catch(() => ({}));
  if (!Array.isArray(photos) || photos.length > 500) return json({ error: 'Bad request' }, 400);
  try {
    const times = photos.map(photoMs).filter((t) => t !== null);
    const texts = await feedTexts();
    const rules = rulesFromEnv();
    // Look only around each photo's own day, so one old photo doesn't pull in years of diary.
    const days = [...new Set(times.map((t) => Math.floor(t / DAY)))].slice(0, 60);
    const all = new Map();
    for (const d of days) {
      for (const text of texts) {
        for (const e of eventsBetween(text, (d - 1) * DAY, (d + 2) * DAY)) all.set(`${e.start}|${e.title}`, e);
      }
    }
    const events = [...all.values()].sort((a, b) => a.start - b.start);
    const coordsOf = photos.some((p) => p.gps) ? await geocode(events) : undefined;
    return json({
      matches: photos.map((p) => {
        const m = matchPhoto(p, events, coordsOf);
        return { ...m, event: m.event && summarise(m.event, rules) };
      }),
      events: events.map((e) => summarise(e, rules)),
    });
  } catch (err) {
    console.error('match failed:', err.message);
    return json({ error: 'Could not read the diary' }, 502);
  }
}
