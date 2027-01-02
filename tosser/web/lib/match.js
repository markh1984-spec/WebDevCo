// Decides which diary event a photo belongs to.
import { londonToMs, londonDate } from './diary.js';

const MIN = 60000;
export const BEFORE = 90 * MIN; // setting up
export const AFTER = 60 * MIN;  // packing down
const NEAR_KM = 1;
const FAR_KM = 5;

const has = (text, word) => text.toLowerCase().includes(word.toLowerCase());

/**
 * Where an event's photos are filed, and whether they may ever be published.
 * Only events on the allow-list are publishable. Everything else, children's
 * parties included, is private unless someone deliberately adds it.
 */
export function classify(event, rules) {
  const visible = `${event.title}\n${event.location}`;
  const childrens = /\bSKP-\d+/.test(event.description)
    || /\b(kids?|child(ren)?('s)?|school|pre-?school|nursery)\b/i.test(event.title);
  const rule = childrens ? null : rules.find((r) => has(visible, r.match));
  return rule ? { group: rule.group, publishable: true } : { group: 'Private', publishable: false };
}

export function rulesFromEnv() {
  const extra = process.env.PUBLIC_EVENTS ? JSON.parse(process.env.PUBLIC_EVENTS) : [];
  return [{ match: 'Pub Champions', group: 'Pub Champions' }, ...extra];
}

/** "Windmill Tavern — Pub Champions Wednesday (...)" -> "Windmill Tavern" */
export const placeName = (title) => title.split(/\s+[—–|·]\s+|\s+-\s+/)[0].replace(/\s*\(.*$/, '').trim();

export function summarise(event, rules) {
  const { group, publishable } = classify(event, rules);
  return {
    id: `${event.start}|${event.title}`,
    title: event.title, place: placeName(event.title), date: event.date,
    start: event.start, end: event.end, allDay: event.allDay, group, publishable,
  };
}

/** Photo's moment in epoch ms. EXIF gives wall-clock time, and usually an offset. */
export function photoMs({ taken, offset }) {
  const m = /^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d:\d\d:\d\d)/.exec(taken || '');
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  const ms = /^[+-]\d\d:\d\d$/.test(offset || '')
    ? Date.parse(`${date}T${m[4]}${offset}`) : londonToMs(date, m[4]);
  return Number.isFinite(ms) ? ms : null;
}

export function km(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Returns { event, sure, why }. `event` is null when nothing fits: the photo
 * goes to Unsorted rather than being guessed at.
 */
export function matchPhoto(photo, events, coordsOf = () => null) {
  const ms = photoMs(photo);
  if (ms === null) return { event: null, sure: false, why: 'No time saved in this photo' };

  const gap = (e) => Math.max(e.start - ms, ms - e.end, 0);
  const options = events
    .filter((e) => !e.allDay && ms >= e.start - BEFORE && ms <= e.end + AFTER)
    .map((e) => {
      const c = photo.gps && coordsOf(e);
      return { e, gap: gap(e), km: c ? km(photo.gps, c) : null };
    });
  const possible = options.filter((o) => o.km === null || o.km <= FAR_KM);
  if (options.length && !possible.length) {
    return { event: null, sure: false, why: 'Taken somewhere else' };
  }
  if (possible.length) {
    const near = (o) => o.km !== null && o.km <= NEAR_KM;
    possible.sort((a, b) => near(b) - near(a) || a.gap - b.gap);
    const [best, next] = possible;
    const clear = !next || (near(best) && !near(next)) || next.gap - best.gap > 15 * MIN;
    return { event: best.e, sure: clear, why: clear ? '' : 'Two events are close together' };
  }

  // An all-day entry says the day but not the place, so it is only a suggestion.
  const day = londonDate(ms);
  const allDay = events.find((e) => e.allDay && !/^\s*away\b/i.test(e.title)
    && day >= londonDate(e.start) && day < londonDate(e.end));
  if (allDay) return { event: allDay, sure: false, why: 'All-day diary entry' };
  return { event: null, sure: false, why: 'Nothing in the diary then' };
}
