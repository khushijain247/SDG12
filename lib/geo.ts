// Location + map helpers. No API keys needed: maps are OpenStreetMap / Google Maps links,
// address search uses Nominatim, and "nearby donation centres" come from OpenStreetMap (Overpass).
export type LatLng = { lat: number; lng: number };
export const validLatLng = (lat: unknown, lng: unknown): boolean =>
typeof lat === 'number' && typeof lng === 'number' && isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
/** Straight-line distance in km (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
return 2 * R * Math.asin(Math.sqrt(h));
}
export const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000 / 50) * 50} m` : `${km.toFixed(km < 10 ? 1 :
0)} km`);
/** Sort anything that has lat/lng by distance from a point; items without a location go last. */
export function sortByDistance<T extends { lat: number | null; lng: number | null }>(items: T[], from: LatLng | null): (T & { km: number | null })[] {
return items
.map((i) => ({ ...i, km: from && validLatLng(i.lat, i.lng) ? distanceKm(from, { lat: i.lat!, lng: i.lng! }) : null }))
.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
}
export const googleMapsLink = (q: { lat?: number | null; lng?: number | null; text?: string }) =>
validLatLng(q.lat, q.lng)
? `https://www.google.com/maps/search/?api=1&query=${q.lat},${q.lng}`
: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.text ?? '')}`;
export const directionsLink = (to: { lat?: number | null; lng?: number | null; text?: string }) =>
validLatLng(to.lat, to.lng)
? `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}`
: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to.text ?? '')}`;
/** Embeddable OpenStreetMap iframe URL for one point (no key). */
export function osmEmbed(p: LatLng, span = 0.006): string {
const bbox = [p.lng - span, p.lat - span, p.lng + span, p.lat + span].join(',');
return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${p.lat},${p.lng}`;
}
/** Digits only, with India's +91 added to 10-digit numbers. Empty if there is no number. */
export function phoneDigits(raw: string | null | undefined): string {
const d = (raw ?? '').replace(/[^\d+]/g, '');
if (!d) return '';
const bare = d.replace(/^\+/, '');
if (bare.length === 10) return '91' + bare;
if (bare.length === 11 && bare.startsWith('0')) return '91' + bare.slice(1);
return bare;
}
export const telLink = (raw: string | null | undefined) => { const d = phoneDigits(raw); return d ? `tel:+${d}` :
''; };
export const whatsappLink = (raw: string | null | undefined, text?: string) => {
const d = phoneDigits(raw);
return d ? `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}` : '';
};
/** The phone's GPS position (asks permission). */
export function currentPosition(): Promise<LatLng> {
return new Promise((resolve, reject) => {
if (typeof navigator === 'undefined' || !navigator.geolocation) return reject(new Error('This phone or browser can’t share its location.'));
navigator.geolocation.getCurrentPosition(
(p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
(e) => reject(new Error(e.code === 1 ? 'Location is blocked. Allow location in your browser settings, or type the address instead.' : 'Couldn’t find your location. Try again outside or type the address.')),
{ enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
);
});
}
/** Address → coordinates using OpenStreetMap Nominatim (free, light use only). */
export async function geocode(query: string): Promise<(LatLng & { label: string }) | null> {
const q = query.trim();
if (!q) return null;
const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
if (!r.ok) throw new Error('The address search is busy. Try again in a moment.');
const j = await r.json();
const hit = Array.isArray(j) ? j[0] : null;
return hit ? { lat: +hit.lat, lng: +hit.lon, label: String(hit.display_name ?? '') } : null;
}
// ───────────── Nearby donation centres (OpenStreetMap) ─────────────
export type NearbyPlace = {
osmId: string; name: string; kind: 'food_bank' | 'community_kitchen' | 'shelter' | 'ngo' | 'temple' | 'other';
lat: number; lng: number; phone: string; email: string; address: string; hours: string; website: string; km: number;
};
export function overpassQuery(c: LatLng, radiusM: number): string {
const a = `(around:${radiusM},${c.lat},${c.lng})`;
return `[out:json][timeout:20];(` +
`nwr["social_facility"~"food_bank|soup_kitchen|shelter|group_home|outreach|assisted_living"]${a};` +
`nwr["amenity"="food_bank"]${a};` +
`nwr["amenity"="social_facility"]["name"]${a};` +
`nwr["office"="ngo"]["name"]${a};` +
`nwr["amenity"="place_of_worship"]["name"]["food"~"yes|free|langar|annadanam"]${a};` +
`);out center tags 60;`;
}
function kindOf(t: Record<string, string>): NearbyPlace['kind'] {
const sf = t.social_facility ?? '';
if (t.amenity === 'food_bank' || sf === 'food_bank') return 'food_bank';
if (sf === 'soup_kitchen') return 'community_kitchen';
if (sf === 'shelter' || sf === 'group_home') return 'shelter';
if (t.office === 'ngo') return 'ngo';
if (t.amenity === 'place_of_worship') return 'temple';
return 'other';
}
/** Turn an Overpass response into a clean, nearest-first list. Exported for tests. */
export function parseOverpass(json: any, from: LatLng): NearbyPlace[] {
const out: NearbyPlace[] = [];
const seen = new Set<string>();
for (const el of json?.elements ?? []) {
const t: Record<string, string> = el.tags ?? {};
const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
const name = (t.name ?? t['name:en'] ?? '').trim();
if (!name || !validLatLng(lat, lng)) continue;
const id = `${el.type}/${el.id}`;
if (seen.has(id)) continue;
seen.add(id);
const address = [t['addr:housenumber'], t['addr:street'], t['addr:suburb'], t['addr:city'] ?? t['addr:town'], t
['addr:postcode']].filter(Boolean).join(', ');
out.push({
osmId: id, name, kind: kindOf(t), lat, lng,
phone: (t.phone ?? t['contact:phone'] ?? '').split(';')[0].trim(),
email: (t.email ?? t['contact:email'] ?? '').split(';')[0].trim(),
address, hours: t.opening_hours ?? '', website: t.website ?? t['contact:website'] ?? '',
km: distanceKm(from, { lat, lng }),
});
}
return out.sort((a, b) => a.km - b.km);
}
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
export async function findNearby(c: LatLng, radiusKm = 5): Promise<NearbyPlace[]> {
const body = 'data=' + encodeURIComponent(overpassQuery(c, Math.round(radiusKm * 1000)));
let lastErr: unknown = null;
for (const url of OVERPASS) {
try {
const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded'
}, body });
if (!r.ok) throw new Error(String(r.status));
return parseOverpass(await r.json(), c);
} catch (e) { lastErr = e; }
}
throw new Error('Couldn’t reach the map service to look for nearby centres. Check the internet and try again.' +
(lastErr ? '' : ''));
}
export const KIND_LABEL: Record<string, string> = {
ngo: 'NGO', food_bank: 'Food bank', shelter: 'Shelter', community_kitchen: 'Community kitchen', temple: 'Temple/gurdwara kitchen', school: 'School', other: 'Other',
};