// Runs on the mini PC. Once a minute: fetch new photos, check them, file them,
// and only then delete the online copy.
import { appendFile, readFile, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as blob from '@vercel/blob';
import { cleanJpeg, fileNameFor, folderFor, saveAtomically, sha256 } from './filing.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOG = path.join(HERE, 'collector.log');
const ABANDONED_MS = 3 * 86400000;
const WAIT_MS = 3 * 60000; // a stalled connection must not stall the loop
const limit = () => AbortSignal.timeout(WAIT_MS);
const ID = /^inbox\/([0-9a-f-]{36})\.json$/;

async function log(line) {
  const text = `${new Date().toISOString()} ${line}`;
  console.log(text);
  try {
    if ((await stat(LOG).catch(() => null))?.size > 1e6) await rename(LOG, `${LOG.slice(0, -4)}.old.log`);
    await appendFile(LOG, `${text}\n`);
  } catch { /* a full disk must not stop the loop */ }
}

async function download(store, token, pathname) {
  const r = await store.get(pathname, { access: 'private', token, useCache: false, abortSignal: limit() });
  if (!r?.stream) throw new Error('not there yet');
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}

/** One pass over everything waiting. Returns how many photos were filed. */
export async function collectOnce(config, store = blob, say = log) {
  const token = config.blobToken;
  const waiting = [];
  let cursor;
  do {
    const page = await store.list({ prefix: 'inbox/', token, cursor, abortSignal: limit() });
    waiting.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  let filed = 0;
  for (const b of waiting) {
    const id = ID.exec(b.pathname)?.[1];
    if (!id) continue;
    const photo = `inbox/${id}.photo`;
    try {
      const details = JSON.parse((await download(store, token, b.pathname)).toString('utf8'));
      const raw = await download(store, token, photo);
      if (raw.length !== details.size || sha256(raw) !== details.sha256) throw new Error('did not arrive intact');

      let target;
      let data;
      try {
        data = await cleanJpeg(raw);
        target = path.join(config.folder, folderFor(details), fileNameFor(details));
      } catch (err) {
        // Keep the untouched original rather than lose it.
        data = raw;
        target = path.join(config.folder, 'Could not convert', `${fileNameFor(details)}.original`);
        await say(`Could not convert a photo: ${err.message}`);
      }
      await saveAtomically(target, data);
      if (sha256(await readFile(target)) !== sha256(data)) throw new Error('did not save correctly');
      await store.del([photo, b.pathname], { token, abortSignal: limit() });
      filed += 1;
    } catch (err) {
      await say(`Will retry ${id}: ${err.message}`);
    }
  }
  // Half-sent uploads (phone lost signal): the phone never marked these as sent.
  const noted = new Set(waiting.map((b) => ID.exec(b.pathname)?.[1]).filter(Boolean));
  const abandoned = waiting.filter((b) => b.pathname.endsWith('.photo')
    && !noted.has(b.pathname.slice(6, -6)) && Date.now() - new Date(b.uploadedAt) > ABANDONED_MS);
  if (abandoned.length) await store.del(abandoned.map((b) => b.pathname), { token, abortSignal: limit() });
  if (filed) await say(`Filed ${filed} photo${filed === 1 ? '' : 's'}`);
  return filed;
}

async function main() {
  const text = await readFile(path.join(HERE, 'config.json'), 'utf8');
  const config = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (!config.blobToken || !config.folder) throw new Error('config.json needs blobToken and folder');
  await log(`Started. Filing into ${config.folder}`);
  if (config.autoPublish) await log('autoPublish is on, but nothing is published: there is no child check yet');
  const once = process.argv.includes('--once');
  let lastError = '';
  for (;;) {
    try { await collectOnce(config); lastError = ''; } catch (err) {
      if (once) throw err;
      if (err.message !== lastError) await log(`Cannot reach the photo store: ${err.message}`);
      lastError = err.message;
    }
    if (once) return;
    await new Promise((r) => setTimeout(r, 60000));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(async (err) => { await log(`Stopped: ${err.message}`); process.exitCode = 1; });
}
