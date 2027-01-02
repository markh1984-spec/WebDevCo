// The permanent home of every photo: private storage under photos/.
import { get, head, list, put, BlobNotFoundError } from '@vercel/blob';
import { cleanJpeg, fileNameFor, folderFor } from './filing.js';

const PRIVATE = { access: 'private', addRandomSuffix: false, allowOverwrite: true };

export async function exists(pathname) {
  try { await head(pathname); return true; } catch (err) {
    if (err instanceof BlobNotFoundError) return false;
    throw err;
  }
}

export const write = (pathname, body, contentType) => put(pathname, body, { ...PRIVATE, contentType });

export async function read(pathname) {
  const r = await get(pathname, { access: 'private', useCache: false });
  return r?.stream ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null;
}

export async function readJson(pathname) {
  const b = await read(pathname);
  return b && JSON.parse(b.toString('utf8'));
}

export async function everything(prefix) {
  const found = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor });
    found.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return found;
}

/** Clean one photo and keep it for good. The same photo twice lands in the same place. */
export async function keep(raw, { event, taken }) {
  const jpeg = await cleanJpeg(raw);
  const pathname = `photos/${folderFor({ event, taken })}/${fileNameFor(taken, jpeg)}`;
  await write(pathname, jpeg, 'image/jpeg');
  return pathname;
}
