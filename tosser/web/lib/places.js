const POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/i;

/** Venue postcodes -> coordinates. Only the postcode is sent, never a photo's location. */
export async function geocode(events) {
  const code = (e) => POSTCODE.exec(e.location)?.slice(1).join('').toUpperCase();
  const codes = [...new Set(events.map(code).filter(Boolean))].slice(0, 100);
  const found = new Map();
  if (codes.length) {
    try {
      const r = await fetch('https://api.postcodes.io/postcodes', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ postcodes: codes }), signal: AbortSignal.timeout(5000),
      });
      for (const { query, result } of (await r.json()).result || []) {
        if (result?.latitude) found.set(query, { lat: result.latitude, lon: result.longitude });
      }
    } catch { /* location is only a tie-breaker: carry on with times alone */ }
  }
  return (e) => found.get(code(e)) || null;
}

