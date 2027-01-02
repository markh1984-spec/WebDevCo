// Runs on the mini PC. Every 10 minutes: copy down any photo it doesn't have.
// It never deletes anything, here or online, and needs nothing but Node.js.
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOG = path.join(HERE, 'collector.log');
const EVERY_MS = 10 * 60000;
const SAFE = /^(Ready|Private|Unsorted)(\/[^<>:"\\|?*\u0000-\u001f/]+){1,3}\/[\w-]+_([0-9a-f]{12})\.jpg$/;

async function log(line) {
  const text = `${new Date().toISOString()} ${line}`;
  console.log(text);
  try {
    if ((await stat(LOG).catch(() => null))?.size > 1e6) await rename(LOG, `${LOG}.old`);
    await appendFile(LOG, `${text}\n`);
  } catch { /* a full disk must not stop the loop */ }
}

/** The file's name ends in its own fingerprint, so a bad copy can't pass. */
const intact = (bytes, print) => createHash('sha256').update(bytes).digest('hex').startsWith(print);

export async function backUpOnce(config, say = log) {
  const ask = async (route, options = {}) => {
    const r = await fetch(new URL(route, config.url), {
      ...options, headers: { 'x-photo-key': config.key, ...options.headers }, signal: AbortSignal.timeout(180000),
    });
    if (!r.ok) throw new Error(r.status === 401 ? 'the key was not accepted' : `Tosser answered ${r.status}`);
    return r;
  };
  const { photos } = await (await ask('/api/backup')).json();
  let copied = 0;
  let failed = 0;
  for (const { path: name, size } of photos) {
    const print = SAFE.exec(name)?.[3];
    if (!print || name.split('/').includes('..')) { failed += 1; continue; }
    const target = path.join(config.folder, ...name.split('/'));
    if ((await stat(target).catch(() => null))?.size === size) continue;
    try {
      const bytes = Buffer.from(await (await ask(`/api/backup?path=${encodeURIComponent(name)}`)).arrayBuffer());
      if (!intact(bytes, print)) throw new Error('did not arrive intact');
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(`${target}.part`, bytes);
      if (!intact(await readFile(`${target}.part`), print)) throw new Error('did not save correctly');
      await rename(`${target}.part`, target);
      copied += 1;
    } catch (err) {
      failed += 1;
      await say(`Will try again: ${name}: ${err.message}`);
    }
  }
  if (copied) await say(`Copied ${copied} photo${copied === 1 ? '' : 's'}`);
  // Only a run where everything is safely here counts as "I'm fine".
  if (!failed) await ask('/api/status', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"from":"pc"}' });
  return { copied, failed };
}

async function main() {
  const config = JSON.parse((await readFile(path.join(HERE, 'config.json'), 'utf8')).replace(/^\uFEFF/, ''));
  const once = process.argv.includes('--once');
  await log(`Started. Backing up to ${config.folder}`);
  let lastError = '';
  for (;;) {
    try { await backUpOnce(config); lastError = ''; } catch (err) {
      if (once) throw err;
      if (err.message !== lastError) await log(`Will try again: ${err.message}`);
      lastError = err.message;
    }
    if (once) return;
    await new Promise((r) => setTimeout(r, EVERY_MS));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(async (err) => { await log(`Stopped: ${err.message}`); process.exitCode = 1; });
}
