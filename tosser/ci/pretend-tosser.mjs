// A stand-in for the live site, used only to test the two installers.
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import http from 'node:http';

const [, , out] = process.argv;
const KEY = 'pretend-key-for-tests';
const jpeg = Buffer.from('a pretend photo');
const print = createHash('sha256').update(jpeg).digest('hex').slice(0, 12);
const photo = `Ready/Pub Champions/The Test Tavern/2026-12-30/2026-12-30_201500_${print}.jpg`;
const say = (x) => appendFileSync(out, `${JSON.stringify(x)}\n`);

http.createServer(async (q, s) => {
  const chunks = [];
  for await (const c of q) chunks.push(c);
  const body = Buffer.concat(chunks);
  const u = new URL(q.url, 'http://x');
  const json = (x, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(x)); };
  if (q.headers['x-photo-key'] !== KEY) return json({ error: 'Wrong key' }, 401);
  if (u.pathname === '/api/status') { if (q.method === 'POST') say({ checkin: JSON.parse(body).from }); return json({ ok: true }); }
  if (u.pathname === '/api/backup') {
    if (!u.searchParams.has('path')) return json({ photos: [{ path: photo, size: jpeg.length }] });
    return u.searchParams.get('path') === photo ? s.end(jpeg) : json({}, 404);
  }
  if (u.pathname === '/api/auto' && q.method === 'GET') return json({ windows: JSON.parse(readFileSync(process.env.WINDOWS, 'utf8')) });
  if (u.pathname === '/api/auto') {
    say({ photo: body.length, jpeg: body[0] === 0xff && body[1] === 0xd8, taken: Number(q.headers['x-taken-ms']), ref: Boolean(q.headers['x-ref']) });
    return json({ result: 'kept' });
  }
  return json({}, 404);
}).listen(8123, '127.0.0.1');
