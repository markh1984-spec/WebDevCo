import assert from 'node:assert/strict';
import test from 'node:test';
import { eventsBetween, londonToMs } from '../lib/diary.js';
import { classify, matchPhoto, photoMs, placeName, rulesFromEnv } from '../lib/match.js';

// A made-up diary with the same shapes as the real one.
const ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:test
BEGIN:VTIMEZONE
TZID:Europe/London
BEGIN:DAYLIGHT
TZOFFSETFROM:+0000
TZOFFSETTO:+0100
TZNAME:BST
DTSTART:19700329T010000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0100
TZOFFSETTO:+0000
TZNAME:GMT
DTSTART:19701025T020000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:pub
DTSTART;TZID=Europe/London:20261202T190000
DTEND;TZID=Europe/London:20261202T230000
RRULE:FREQ=WEEKLY;BYDAY=WE
EXDATE;TZID=Europe/London:20270106T190000
SUMMARY:The Test Tavern — Pub Champions Wednesday (bingo)
LOCATION:AB1 2CD — 1 High Street
END:VEVENT
BEGIN:VEVENT
UID:pub
RECURRENCE-ID;TZID=Europe/London:20270113T190000
DTSTART;TZID=Europe/London:20270114T190000
DTEND;TZID=Europe/London:20270114T230000
SUMMARY:The Test Tavern — Pub Champions Wednesday (bingo)
END:VEVENT
BEGIN:VEVENT
UID:late
DTSTART;TZID=Europe/London:20261203T203000
DTEND;TZID=Europe/London:20261204T010000
RRULE:FREQ=WEEKLY;BYDAY=TH
SUMMARY:Late Bar — weekly Thursday
END:VEVENT
BEGIN:VEVENT
UID:day
DTSTART;VALUE=DATE:20261228
DTEND;VALUE=DATE:20261229
SUMMARY:Arena all day
END:VEVENT
BEGIN:VEVENT
UID:away
DTSTART;VALUE=DATE:20270104
DTEND;VALUE=DATE:20270112
SUMMARY:AWAY — holiday
END:VEVENT
BEGIN:VEVENT
UID:party
DTSTART:20261218T150000Z
DTEND:20261218T170000Z
SUMMARY:Sam's 5th · Disco — A Parent
DESCRIPTION:Ref: SKP-00001. Pub Champions mentioned here
END:VEVENT
BEGIN:VEVENT
UID:summer
DTSTART;TZID=Europe/London:20260715T190000
DTEND;TZID=Europe/London:20260715T230000
SUMMARY:Summer Arms — Pub Champions
END:VEVENT
END:VCALENDAR`.replaceAll('\n', '\r\n');

const around = (d) => eventsBetween(ICS, londonToMs(d) - 86400000, londonToMs(d) + 2 * 86400000);
const match = (taken, extra = {}, coords) => matchPhoto({ taken, offset: '+00:00', ...extra }, around(taken.slice(0, 10).replaceAll(':', '-')), coords);

test('a Wednesday evening photo belongs to the pub', () => {
  const m = match('2026:12:30 20:15:00');
  assert.equal(placeName(m.event.title), 'The Test Tavern');
  assert.equal(m.event.date, '2026-12-30');
  assert.equal(m.sure, true);
});
test('set-up counts, mid-afternoon does not', () => {
  assert.ok(match('2026:12:30 17:45:00').event);
  assert.equal(match('2026:12:30 15:00:00').event, null);
});
test('the Wednesday away is not matched', () => assert.equal(match('2027:01:06 20:15:00').event, null));
test('a moved night follows the diary', () => {
  assert.equal(match('2027:01:13 20:15:00').event, null);
  assert.equal(match('2027:01:14 19:30:00').event.date, '2027-01-14');
});
test('after midnight still counts as the night before', () => {
  const m = match('2026:12:11 00:40:00');
  assert.equal(placeName(m.event.title), 'Late Bar');
  assert.equal(m.event.date, '2026-12-10');
});
test('an all-day entry is a suggestion only', () => {
  const m = match('2026:12:28 16:00:00');
  assert.equal(m.event.title, 'Arena all day');
  assert.equal(m.sure, false);
});
test('no time saved means unsorted', () => assert.equal(matchPhoto({ taken: null }, []).event, null));
test('a photo taken miles away is not matched', () => {
  const there = () => ({ lat: 51.4, lon: 0.37 });
  assert.equal(match('2026:12:30 20:15:00', { gps: { lat: 51.51, lon: -0.12 } }, there).event, null);
  assert.ok(match('2026:12:30 20:15:00', { gps: { lat: 51.401, lon: 0.37 } }, there).sure);
});
test('overlapping events: location decides, otherwise ask', () => {
  const s = londonToMs('2026-12-30', '19:00:00');
  const two = ['A', 'B'].map((title) => ({ title, start: s, end: s + 36e5, allDay: false }));
  const p = { taken: '2026:12:30 19:30:00', offset: '+00:00', gps: { lat: 51, lon: 0 } };
  assert.equal(matchPhoto({ ...p, gps: null }, two).sure, false);
  const m = matchPhoto(p, two, (e) => (e.title === 'B' ? { lat: 51, lon: 0 } : { lat: 51.03, lon: 0 }));
  assert.equal(m.event.title, 'B');
  assert.equal(m.sure, true);
});
test('summer time, with and without an offset', () => {
  assert.equal(photoMs({ taken: '2026:07:15 20:00:00' }), Date.parse('2026-07-15T19:00:00Z'));
  assert.equal(match('2026:07:15 22:59:00', { offset: null }).event.title, 'Summer Arms — Pub Champions');
});
test('only listed events can be published', () => {
  const rules = rulesFromEnv();
  const ok = (title, description = '') => classify({ title, description, location: '' }, rules).publishable;
  assert.equal(ok('X — Pub Champions'), true);
  assert.equal(ok('Sam’s 5th', 'Pub Champions Ref: SKP-00001'), false);
  assert.equal(ok('Kids quiz — Pub Champions'), false);
  assert.equal(ok('Dentist'), false);
});
