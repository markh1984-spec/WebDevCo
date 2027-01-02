// The automatic route: the MacBook asks when the listed events were, picks the
// photos taken at them, and sends only those. Everything else stays on the Mac.
import { createHash } from 'node:crypto';
import { eventsBetween, feedTexts } from './diary.js';
import { AFTER, BEFORE, classify, matchPhoto, photoMs, rulesFromEnv, summarise } from './match.js';
import { geocode } from './places.js';

const DAY = 86400000;

/** Epoch ms -> "2026:12:30 20:15:00" in London, the shape a camera uses. */
export function takenAt(ms) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'medium' })
    .format(ms).replace(/-/g, ':');
}

/** Remembers what has been sent without keeping the photo's own reference. */
export const markerFor = (ref) => `seen/${createHash('sha256').update(String(ref)).digest('hex').slice(0, 32)}`;

async function diary(from, to) {
  return (await feedTexts()).flatMap((t) => eventsBetween(t, from, to)).sort((a, b) => a.start - b.start);
}

/** When to look for photos: listed events only, with set-up and pack-down time. No names. */
export async function windows(days, now = Date.now()) {
  const rules = rulesFromEnv();
  const events = (await diary(now - days * DAY, now)).filter((e) => !e.allDay && classify(e, rules).publishable);
  const coordsOf = await geocode(events);
  return events.map((e) => ({ from: e.start - BEFORE, to: e.end + AFTER, ...(coordsOf(e) || {}) }));
}

/** The listed event a photo belongs to, or null. */
export async function autoEvent(ms, gps) {
  const photo = { taken: takenAt(ms), offset: null, gps };
  if (!Number.isFinite(ms) || photoMs(photo) === null) return null;
  const events = await diary(ms - DAY, ms + DAY);
  const { event } = matchPhoto(photo, events, gps ? await geocode(events) : undefined);
  if (!event || event.allDay) return null;
  const s = summarise(event, rulesFromEnv());
  return s.publishable ? s : null;
}
