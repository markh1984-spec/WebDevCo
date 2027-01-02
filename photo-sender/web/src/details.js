// Reads when and where a photo was taken.
import exifr from 'exifr/dist/full.esm.mjs';

const OPTIONS = {
  reviveValues: false, gps: true,
  pick: ['DateTimeOriginal', 'CreateDate', 'OffsetTimeOriginal', 'OffsetTime', 'GPSLatitude', 'GPSLongitude', 'GPSLatitudeRef', 'GPSLongitudeRef'],
};

/**
 * exifr only recognises some HEIC layouts, and newer iPhones use others. The
 * details themselves are always stored the same way, so find them directly:
 * "Exif", two zero bytes, then a TIFF header.
 */
function findExif(bytes) {
  for (let i = bytes.indexOf(0x45); i !== -1 && i < bytes.length - 14; i = bytes.indexOf(0x45, i + 1)) {
    if (bytes[i + 1] !== 0x78 || bytes[i + 2] !== 0x69 || bytes[i + 3] !== 0x66 || bytes[i + 4] || bytes[i + 5]) continue;
    const big = bytes[i + 6] === 0x4d && bytes[i + 7] === 0x4d && bytes[i + 8] === 0 && bytes[i + 9] === 0x2a;
    const little = bytes[i + 6] === 0x49 && bytes[i + 7] === 0x49 && bytes[i + 8] === 0x2a && bytes[i + 9] === 0;
    if (big || little) return bytes.slice(i + 6, i + 6 + 262144);
  }
  return null;
}

const time = (x) => x?.DateTimeOriginal || x?.CreateDate || null;
const parse = (bytes) => exifr.parse(bytes, OPTIONS).catch(() => null);

/** bytes: Uint8Array of the whole file */
export async function photoDetails(bytes) {
  let x = await parse(bytes);
  if (!time(x)) {
    const tiff = findExif(bytes);
    if (tiff) x = await parse(tiff);
  }
  return {
    taken: time(x),
    offset: x?.OffsetTimeOriginal || x?.OffsetTime || null,
    gps: Number.isFinite(x?.latitude) && Number.isFinite(x?.longitude) ? { lat: x.latitude, lon: x.longitude } : null,
  };
}
