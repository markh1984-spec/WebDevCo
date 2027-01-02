import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import { autoEvent, markerFor, takenAt, windows } from '../lib/auto.js';
import { messageFor, quiet } from '../lib/health.js';

const event = (title, start, end, extra = '') => `BEGIN:VEVENT\r\nUID:${title}\r\nDTSTART:${start}\r\nDTEND:${end}\r\nSUMMARY:${title}\r\n${extra}END:VEVENT\r\n`;
const ICS = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:t\r\n${
  event('Test Tavern — Pub Champions', '20261230T190000Z', '20261230T230000Z')
}${event('Sam 5th — Disco', '20261229T150000Z', '20261229T170000Z', 'DESCRIPTION:Ref: SKP-00001\r\n')
}${event('Dentist', '20261228T100000Z', '20261228T110000Z')}END:VCALENDAR`;
const server = http.createServer((q, s) => s.end(ICS));
before(async () => {
  await new Promise((r) => { server.listen(0, r); });
  process.env.CALENDAR_URLS = `http://localhost:${server.address().port}/`;
});
after(() => { server.close(); server.closeAllConnections(); });

test('only photos from listed events are wanted', async () => {
  const at = (t) => autoEvent(Date.parse(t));
  assert.equal((await at('2026-12-30T20:15:00Z')).place, 'Test Tavern');
  assert.equal(await at('2026-12-30T12:00:00Z'), null);
  assert.equal(await at('2026-12-29T16:00:00Z'), null); // a children's party
  assert.equal(await at('2026-12-28T10:30:00Z'), null); // private life
});
test('the Mac is told times of listed events, and nothing else', async () => {
  const w = await windows(30, Date.parse('2027-01-02T12:00:00Z'));
  assert.deepEqual(w, [{ from: Date.parse('2026-12-30T17:30:00Z'), to: Date.parse('2026-12-31T00:00:00Z') }]);
});
test('times are written as London time', () =>
  assert.equal(takenAt(Date.parse('2026-07-15T19:15:00Z')), '2026:07:15 20:15:00'));
test('different photos have different markers', () => assert.notEqual(markerFor('a'), markerFor('b')));
test('one message per problem, and only about machines that once worked', () => {
  const now = Date.parse('2027-01-10T09:00:00Z');
  const day = 86400000;
  assert.deepEqual(quiet({ mac: now - 2 * day, pc: null }, now), []);
  assert.deepEqual(quiet({ mac: now - 4 * day, pc: now }, now), ['mac']);
  assert.match(messageFor(['mac'], []), /MacBook has been quiet/);
  assert.equal(messageFor(['mac'], ['mac']), null);
  assert.match(messageFor(['mac', 'pc'], ['mac']), /mini PC/);
  assert.equal(messageFor([], ['mac']), null);
});
