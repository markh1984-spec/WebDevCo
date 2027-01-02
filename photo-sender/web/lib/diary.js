// Reads Google Calendar's private iCal feeds and turns them into plain events.
import ICAL from 'ical.js';

const TZ = 'Europe/London';
const DAY = 86400000;

/** "2026-12-30", "23:40:05" as London wall-clock time -> epoch ms. */
export function londonToMs(date, time = '00:00:00') {
  const guess = Date.parse(`${date}T${time}Z`);
  const shown = new Intl.DateTimeFormat('sv-SE', {
    timeZone: TZ, dateStyle: 'short', timeStyle: 'medium',
  }).format(guess);
  return guess - (Date.parse(`${shown.replace(' ', 'T')}Z`) - guess);
}

export const londonDate = (ms) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, dateStyle: 'short' }).format(ms);

const isoDate = (t) => t.toString().slice(0, 10);
const toMs = (t) => (t.isDate ? londonToMs(isoDate(t))
  : t.zone === ICAL.Timezone.localTimezone ? londonToMs(isoDate(t), t.toString().slice(11, 19))
  : t.toJSDate().getTime());

/** Every event in the feed text that touches [fromMs, toMs]. */
export function eventsBetween(icsText, fromMs, toMsLimit) {
  const cal = new ICAL.Component(ICAL.parse(icsText));
  for (const tz of cal.getAllSubcomponents('vtimezone')) {
    ICAL.TimezoneService.register(tz);
  }
  const masters = [];
  const exceptions = new Map();
  for (const c of cal.getAllSubcomponents('vevent')) {
    if (c.hasProperty('recurrence-id')) {
      const uid = c.getFirstPropertyValue('uid');
      exceptions.set(uid, [...(exceptions.get(uid) || []), c]);
    } else masters.push(c);
  }

  const found = [];
  const add = (item, start, end) => {
    const c = item.component;
    if (c.getFirstPropertyValue('status') === 'CANCELLED') return;
    const s = toMs(start);
    const e = toMs(end);
    if (e < fromMs || s > toMsLimit) return;
    found.push({
      title: item.summary || 'Untitled',
      location: item.location || '',
      description: item.description || '',
      start: s, end: e, allDay: start.isDate, date: londonDate(s),
    });
  };

  for (const c of masters) {
    const ev = new ICAL.Event(c);
    const own = exceptions.get(ev.uid) || [];
    exceptions.delete(ev.uid);
    if (!ev.isRecurring()) { add(ev, ev.startDate, ev.endDate); continue; }
    own.forEach((x) => ev.relateException(x));
    const it = ev.iterator();
    for (let next = it.next(), n = 0; next && n < 20000; next = it.next(), n += 1) {
      // A moved occurrence can sit away from its original slot, so look a little wider.
      if (toMs(next) > toMsLimit + 31 * DAY) break;
      if (toMs(next) < fromMs - 62 * DAY) continue;
      const d = ev.getOccurrenceDetails(next);
      add(d.item, d.startDate, d.endDate);
    }
  }
  // Exceptions whose series is not in the feed still stand as events.
  for (const list of exceptions.values()) {
    for (const c of list) { const ev = new ICAL.Event(c); add(ev, ev.startDate, ev.endDate); }
  }
  return found.sort((a, b) => a.start - b.start);
}

let cache = { at: 0, texts: [] };

export async function feedTexts() {
  if (Date.now() - cache.at < 60000) return cache.texts;
  const urls = (process.env.CALENDAR_URLS || '').split(/[\s,]+/).filter(Boolean);
  if (!urls.length) throw new Error('CALENDAR_URLS is not set');
  const texts = await Promise.all(urls.map(async (u) => {
    const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`A calendar feed answered ${r.status}`); // never log the secret URL
    return r.text();
  }));
  cache = { at: Date.now(), texts };
  return texts;
}
