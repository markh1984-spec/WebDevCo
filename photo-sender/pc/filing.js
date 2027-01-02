// Turns one received photo into a clean JPG in the right folder.
import { createHash } from 'node:crypto';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import convertHeic from 'heic-convert';
import sharp from 'sharp';

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/** A name Windows accepts, that can never climb out of its folder. */
export function safeName(text) {
  const s = String(text || '').normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ')
    .slice(0, 80).replace(/^[. ]+|[. ]+$/g, '');
  return !s ? 'Unnamed' : RESERVED.test(s) ? `${s}_` : s;
}

const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');

/** Ready = could be used publicly. Private and Unsorted are never published. */
export function folderFor({ event, taken }) {
  if (event && isDate(event.date)) {
    const where = [safeName(event.place), event.date];
    return event.publishable === true
      ? path.join('Ready', safeName(event.group), ...where)
      : path.join('Private', ...where);
  }
  const day = String(taken || '').slice(0, 10).replaceAll(':', '-');
  return path.join('Unsorted', isDate(day) ? day : 'No date');
}

export function fileNameFor({ taken, sha256 }) {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(taken || '');
  return `${m ? `${m[1]}-${m[2]}-${m[3]}_${m[4]}${m[5]}${m[6]}` : 'photo'}_${sha256.slice(0, 8)}.jpg`;
}

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

const isHeic = (b) => b.toString('latin1', 4, 8) === 'ftyp'
  && /hei|hev|mif1|msf1/.test(b.toString('latin1', 8, 32));

/** Upright JPG with every hidden detail (location, time, phone model) left out. */
export async function cleanJpeg(buf) {
  const src = isHeic(buf)
    ? Buffer.from(await convertHeic({ buffer: buf, format: 'JPEG', quality: 0.95 })) : buf;
  return sharp(src).rotate().jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

export async function saveAtomically(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.part`, data);
  await rename(`${file}.part`, file);
}

/**
 * Auto-publishing is not built: photos are only filed. To add it, write a check
 * that looks for children and pass it here. Without one this always says no,
 * whatever the setting in config.json.
 */
export async function mayAutoPublish(details, jpeg, config, childCheck = null) {
  if (config.autoPublish !== true || details.event?.publishable !== true || !childCheck) return false;
  try { return (await childCheck(jpeg)) === 'none'; } catch { return false; }
}
