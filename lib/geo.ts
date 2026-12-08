// Location helpers. Everything here uses free OpenStreetMap services: no API key needed.

export type LatLng = { lat: number; lng: number };

/** Straight-line distance in km (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatKm(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

export const hasPoint = (p: { lat?: number | null; lng?: number | null } | null | undefined): p is LatLng =>
  p != null && typeof p.lat === 'number' && typeof p.lng === 'number' && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** Google Maps directions link. Uses coordinates when known, otherwise the address text. */
export function directionsUrl(to: { lat?: number | null; lng?: number | null; label?: string }): string {
  const dest = hasPoint(to) ? `${to.lat},${to.lng}` : encodeURIComponent(to.label ?? '');
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
}

export function mapSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** OpenStreetMap embeddable map with one marker. */
export function osmEmbedUrl(p: LatLng, spread = 0.006): string {
  const bbox = [p.lng - spread * 1.6, p.lat - spread, p.lng + spread * 1.6, p.lat + spread].map((n) => n.toFixed(5)).join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

/** Phone number → wa.me link (assumes India when 10 digits). */
export function whatsappUrl(phone: string | null | undefined): string {
  const d = (phone ?? '').replace(/[^\d]/g, '');
  if (d.length < 10) return '';
  const full = d.length === 10 ? '91' + d : d.replace(/^0+/, '');
  return `https://wa.me/${full}`;
}
export const telHref = (phone: string | null | undefined) => {
  const d = (phone ?? '').replace(/[^\d+]/g, '');
  return d.length >= 5 ? `tel:${d}` : '';
};

/** Where is the user right now? Rejects with a plain reason. */
export function getPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { reject(new Error('unsupported')); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? 'denied' : 'unavailable')),
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 5 * 60_000 },
    );
  });
}

/** Turn an address or area name into coordinates (OpenStreetMap Nominatim). Returns null if not found. */
export async function geocode(query: string): Promise<LatLng | null> {
  const q = query.trim();
  if (!q) return null;
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('lookup failed');
  const j = await r.json();
  const first = Array.isArray(j) ? j[0] : null;
  if (!first) return null;
  const lat = Number(first.lat), lng = Number(first.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

// ───────── Nearby places that may accept food (from OpenStreetMap volunteers' data) ─────────
export type NearbyPlace = {
  id: string; name: string; kind: string; lat: number; lng: number;
  phone: string; hours: string; address: string; website: string; km: number;
};

export function overpassQuery(c: LatLng, radiusM: number): string {
  const around = `(around:${Math.round(radiusM)},${c.lat},${c.lng})`;
  return `[out:json][timeout:20];(nwr${around}["amenity"="social_facility"]["name"];nwr${around}["amenity"="food_bank"]["name"];);out center tags 80;`;
}

const KIND: Record<string, string> = {
  food_bank: 'Food bank', soup_kitchen: 'Community kitchen', shelter: 'Shelter', outreach: 'Outreach',
  group_home: 'Children’s or care home', nursing_home: 'Old-age home', assisted_living: 'Old-age home', ambulatory_care: 'Care centre',
};

export function parseOverpass(json: any, from: LatLng): NearbyPlace[] {
  const out: NearbyPlace[] = [];
  const seen = new Set<string>();
  for (const e of json?.elements ?? []) {
    const tags = e.tags ?? {};
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    if (!tags.name || typeof lat !== 'number' || typeof lng !== 'number') continue;
    const key = `${String(tags.name).toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const sf = String(tags.social_facility ?? (tags.amenity === 'food_bank' ? 'food_bank' : ''));
    const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'] ?? tags['addr:neighbourhood'], tags['addr:city']].filter(Boolean).join(', ');
    out.push({
      id: `${e.type}/${e.id}`, name: String(tags.name), kind: KIND[sf] ?? 'Social service', lat, lng,
      phone: String(tags.phone ?? tags['contact:phone'] ?? tags['contact:mobile'] ?? ''),
      hours: String(tags.opening_hours ?? ''), address,
      website: String(tags.website ?? tags['contact:website'] ?? ''),
      km: distanceKm(from, { lat, lng }),
    });
  }
  return out.sort((a, b) => a.km - b.km);
}

export async function findNearby(c: LatLng, radiusKm: number): Promise<NearbyPlace[]> {
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + encodeURIComponent(overpassQuery(c, radiusKm * 1000)),
  });
  if (!r.ok) throw new Error('lookup failed');
  return parseOverpass(await r.json(), c);
}
