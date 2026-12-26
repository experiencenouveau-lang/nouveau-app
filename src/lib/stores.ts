// Bookstore directory. The phone's location never leaves the phone: the app asks the script for a city's list
// and works out distances here.
import { API_URL } from './member';
import { deviceId } from './leagueclub';

export interface Store {
  id: string; name: string; area: string; city: string; country: string; lat: number | null; lng: number | null; verified: boolean;
  address: string; phone: string; hours: string; sells: string; bookswap: boolean; offer: string; pick: string; hasPhoto: boolean;
  source: 'osm' | 'nouveau'; photo?: string; km?: number;
  type: 'shop' | 'online' | 'both'; delivers: string; order: string;
}
export interface City { city: string; country: string; stores: number; lat: number | null; lng: number | null }
export interface Here { lat: number; lng: number }

const LS = 'nv-stores';
type Saved = { city?: string; asked?: boolean; denied?: boolean };
export function saved(): Saved { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } }
export function save(s: Saved) { try { localStorage.setItem(LS, JSON.stringify({ ...saved(), ...s })); } catch { /* private mode */ } }

async function getJson<T>(params: Record<string, string>): Promise<T> {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try { const r = await fetch(`${API_URL}?${new URLSearchParams(params)}`, { signal: ctrl.signal }); return await r.json(); }
  finally { clearTimeout(t); }
}
export const cities = () => getJson<{ ok: boolean; cities: City[] }>({ action: 'cities' });
export const storesIn = (city: string) => getJson<{ ok: boolean; city: string; stores: Store[]; online: Store[]; credit: string }>({ action: 'stores', city });
export const store = (id: string) => getJson<{ ok: boolean; store: Store; credit: string }>({ action: 'store', id });

async function post(body: Record<string, unknown>): Promise<{ ok: boolean; reason?: string; kind?: string; id?: string }> {
  const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, device: await deviceId() }) });
  return r.json();
}
export const claimStore = (d: Record<string, unknown>) => post({ type: 'storeClaim', ...d });
export const reportStore = (id: string, text: string, website = '') => post({ type: 'storeReport', id, text, website });

/** Asks for the location once. Resolves null when denied, unavailable or slow. */
export function locate(): Promise<Here | null | 'denied'> {
  return new Promise((ok) => {
    if (!('geolocation' in navigator)) return ok(null);
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => ok(e.code === 1 ? 'denied' : null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  });
}

export function km(a: Here, lat: number | null, lng: number | null): number | undefined {
  if (lat === null || lng === null) return undefined;
  const R = 6371, r = (d: number) => d * Math.PI / 180;
  const dLat = r(lat - a.lat), dLng = r(lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const kmText = (k?: number) => (k === undefined ? '' : k < 1 ? `${Math.round(k * 1000 / 50) * 50} m` : `${k < 10 ? k.toFixed(1) : Math.round(k)} km`);

/** The nearest city with stores, if it is within 80 km. */
export function nearestCity(here: Here, list: City[]): City | null {
  let best: City | null = null, d = Infinity;
  for (const c of list) { const k = km(here, c.lat, c.lng); if (k !== undefined && k < d) { d = k; best = c; } }
  return best && d <= 80 ? best : null;
}

/** Verified first, then the rest; nearest first within each, then by name. */
export function sortStores(list: Store[], here: Here | null): Store[] {
  const withKm = list.map((s) => ({ ...s, km: here ? km(here, s.lat, s.lng) : undefined }));
  const by = (a: Store, b: Store) => (a.km ?? 1e9) - (b.km ?? 1e9) || a.name.localeCompare(b.name);
  return [...withKm.filter((s) => s.verified).sort(by), ...withKm.filter((s) => !s.verified).sort(by)];
}

/** Geo link on Android, Apple Maps on iPhone and iPad, OpenStreetMap elsewhere. */
export function mapsLink(s: Store, ua = navigator.userAgent): string {
  const q = encodeURIComponent([s.name, s.address || s.area, s.city].filter(Boolean).join(', '));
  const has = s.lat !== null && s.lng !== null;
  if (/android/i.test(ua)) return has ? `geo:${s.lat},${s.lng}?q=${s.lat},${s.lng}(${encodeURIComponent(s.name)})` : `geo:0,0?q=${q}`;
  if (/iphone|ipad|ipod|macintosh.*mobile/i.test(ua)) return has ? `https://maps.apple.com/?ll=${s.lat},${s.lng}&q=${encodeURIComponent(s.name)}` : `https://maps.apple.com/?q=${q}`;
  return has ? `https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lng}#map=18/${s.lat}/${s.lng}` : `https://www.openstreetmap.org/search?query=${q}`;
}
export const telLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const deliversText = (d: string) => (/nationwide/i.test(d) ? 'Delivers nationwide' : d ? `Delivers to ${d}` : '');
/** Only https links, as the script sends them. */
export const safeLink = (u: string) => (/^https:\/\//i.test(u) ? u : '');
