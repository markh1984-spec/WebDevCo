// The automatic route: an iPhone Shortcut offers each recent photo, and only
// those taken at one of the listed (publishable) events are ever accepted.
import { createHash } from 'node:crypto';
import { eventsBetween, feedTexts } from './diary.js';
import { matchPhoto, photoMs, rulesFromEnv, summarise } from './match.js';
import { geocode } from './places.js';

const DAY = 86400000;

/** "2026-12-30T20:15:00+00:00" -> { taken, offset } in the shape the camera uses. */
export function readTaken(text) {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d:\d\d)(Z|[+-]\d\d:?\d\d)?$/.exec((text || '').trim());
  if (!m) return null;
  const zone = m[5] === 'Z' ? '+00:00' : m[5]?.replace(/^(...)(\d\d)$/, '$1:$2');
  return { taken: `${m[1]}:${m[2]}:${m[3]} ${m[4]}`, offset: zone || null };
}

/** Remembers what has been sent without keeping the photo's name. */
export const markerFor = (taken, name) =>
  `seen/${createHash('sha256').update(`${taken}|${name}`).digest('hex').slice(0, 32)}`;

/** The listed event this photo belongs to, or null. */
export async function autoEvent(photo) {
  const ms = photoMs(photo);
  if (ms === null) return null;
  const events = (await feedTexts()).flatMap((t) => eventsBetween(t, ms - DAY, ms + DAY))
    .sort((a, b) => a.start - b.start);
  const { event } = matchPhoto(photo, events, photo.gps ? await geocode(events) : undefined);
  if (!event || event.allDay) return null;
  const s = summarise(event, rulesFromEnv());
  return s.publishable ? s : null;
}
