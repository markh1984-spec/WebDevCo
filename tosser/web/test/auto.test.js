import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { autoEvent, markerFor, readTaken } from '../lib/auto.js';

const event = (title, start, end, extra = '') => `BEGIN:VEVENT\r\nUID:${title}\r\nDTSTART:${start}\r\nDTEND:${end}\r\nSUMMARY:${title}\r\n${extra}END:VEVENT\r\n`;
const ICS = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:t\r\n${
  event('Test Tavern — Pub Champions', '20261230T190000Z', '20261230T230000Z')
}${event('Sam 5th — Disco', '20261229T150000Z', '20261229T170000Z', 'DESCRIPTION:Ref: SKP-00001\r\n')
}${event('Dentist', '20261228T100000Z', '20261228T110000Z')}END:VCALENDAR`;

test('only photos from listed events are wanted', async () => {
  const server = http.createServer((q, s) => s.end(ICS)).listen(0);
  process.env.CALENDAR_URLS = `http://localhost:${server.address().port}/`;
  const at = (t) => autoEvent(readTaken(t));
  assert.equal((await at('2026-12-30T20:15:00+00:00')).place, 'Test Tavern');
  assert.equal(await at('2026-12-30T12:00:00+00:00'), null);
  assert.equal(await at('2026-12-29T16:00:00+00:00'), null); // a children's party
  assert.equal(await at('2026-12-28T10:30:00+00:00'), null); // private life
  server.close(); server.closeAllConnections();
});
test('reads the date however the phone writes its time zone', () => {
  const want = { taken: '2026:07:15 20:15:00', offset: '+01:00' };
  assert.deepEqual(readTaken('2026-07-15T20:15:00+01:00'), want);
  assert.deepEqual(readTaken('2026-07-15T20:15:00+0100'), want);
  assert.equal(readTaken('2026-07-15T20:15:00Z').offset, '+00:00');
  assert.equal(readTaken('15 July'), null);
});
test('photos taken in the same second stay separate', () =>
  assert.notEqual(markerFor('x', 'IMG_1'), markerFor('x', 'IMG_2')));
