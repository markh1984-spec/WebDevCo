import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s) => createHash('sha256').update(String(s)).digest();

/** True only when PHOTO_KEY is set (16+ characters) and the caller sent it. */
export function keyOk(given) {
  const want = process.env.PHOTO_KEY || '';
  return want.length >= 16 && timingSafeEqual(digest(given || ''), digest(want));
}

export const requestOk = (request) => keyOk(request.headers.get('x-photo-key'));

export const json = (body, status = 200) => Response.json(body, { status });
