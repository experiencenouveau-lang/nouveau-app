// League clubs: members of a partner club join the app through their club's link ("#club=<code>").
// The club card and joins live in the sign-up script ("League clubs" and "Club members" tabs).
import { useEffect, useState } from 'preact/hooks';
import { get, set, del, createStore } from 'idb-keyval';
import { API_URL } from './member';
import { STAGING, trackEvent } from './track';

const store = createStore('nouveau-member', 'kv');

export interface MyClub { code: string; name: string; country: string; city: string; title?: string; points?: number; joined?: number; joinedAt: number; lid?: string; email?: string }
export interface ClubCard { code: string; name: string; country: string; city: string; members: string; title: string; points: number; joined: number; tagline?: string; accent?: string; logo?: string; format?: 'shared' | 'own'; lid?: string }

export const CODE_RE = /^[A-Za-z2-9]{8}$/;
export const clubLink = (code: string) => `${location.origin}${location.pathname}#club=${code}`;

export const getClub = () => get<MyClub>('club', store);
async function saveClub(c: MyClub) { await set('club', c, store); window.dispatchEvent(new Event('nv:club')); }

/** A random id for this device, so a club counts each member once. Never tied to a name or email. */
export async function deviceId() {
  let id = await get<string>('device', store);
  if (!id) {
    const b = crypto.getRandomValues(new Uint8Array(16));
    id = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    await set('device', id, store);
  }
  return id;
}

async function post(body: Record<string, unknown>) {
  const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return res.json();
}

/** The club behind a link, or null if the code isn't an approved club. */
export async function fetchClub(code: string): Promise<ClubCard | null> {
  if (!CODE_RE.test(code)) return null;
  const res = await fetch(`${API_URL}?${new URLSearchParams({ action: 'club', code: code.toUpperCase() })}`);
  const j = await res.json();
  return j.ok ? j.club : null;
}

/** Joins a club on this device. Returns 'busy' when the club has had its share of new members today (try tomorrow). */
export const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/;
export async function joinClub(card: ClubCard, name: string, email = '', before?: () => Promise<unknown>): Promise<'ok' | 'busy' | 'email'> {
  email = email.trim().toLowerCase();
  if (email && !EMAIL_RE.test(email)) return 'email';
  const mine: MyClub = { code: card.code, name: card.name, country: card.country, city: card.city, title: card.title, points: card.points, joined: card.joined, joinedAt: Date.now(), lid: card.lid, ...(email ? { email } : {}) };
  if (STAGING) { await saveClub(mine); return 'ok'; }   // the testing copy never writes to the live club list
  try {
    const r = await post({ type: 'clubjoin', code: card.code, device: await deviceId(), name: name.slice(0, 40), ...(email ? { email } : {}) });
    if (r?.reason === 'busy') return 'busy';
    if (r?.reason === 'email') return 'email';
    if (r?.ok && before) await before().catch(() => { /* the club page loads on its own */ });
    await saveClub(r?.ok ? { ...mine, joined: r.club.joined, lid: r.club.lid || mine.lid } : mine);
  } catch { await saveClub(mine); /* offline: the club still shows on this device */ }
  trackEvent('club_joined', card.name);
  return 'ok';
}

/** The email the member's club hosts can use for club updates (blank removes it). Stored with the club, never public. */
export async function setClubEmail(email: string): Promise<'ok' | 'email' | 'offline'> {
  const c = await getClub();
  if (!c) return 'offline';
  email = email.trim().toLowerCase();
  if (email && !EMAIL_RE.test(email)) return 'email';
  try {
    if (!STAGING) {
      const r = await post({ type: 'clubemail', code: c.code, device: await deviceId(), email });
      if (r?.reason === 'email') return 'email';
      if (!r?.ok) return 'offline';
    }
  } catch { return 'offline'; }
  const next: MyClub = { ...c }; if (email) next.email = email; else delete next.email;
  await saveClub(next);
  return 'ok';
}

export async function leaveClub() {
  const c = await getClub();
  await del('club', store);
  window.dispatchEvent(new Event('nv:club'));
  trackEvent('club_left', c?.name ?? '');
  if (STAGING) return;
  try { await post({ type: 'clubleave', device: await deviceId() }); } catch { /* best effort */ }
}

/** Refreshes the stored club card (title, points, joined count); drops it if the club's link was reset or removed. */
export async function refreshClub() {
  const c = await getClub();
  if (!c || !navigator.onLine) return;
  try {
    const card = await fetchClub(c.code);
    if (card) await saveClub({ ...c, name: card.name, title: card.title, points: card.points, joined: card.joined });
  } catch { /* keep what we have */ }
}

export function useClub() {
  const [c, setC] = useState<MyClub | null | undefined>(undefined);
  useEffect(() => {
    const load = () => getClub().then((x) => setC(x ?? null));
    load();
    window.addEventListener('nv:club', load);
    return () => window.removeEventListener('nv:club', load);
  }, []);
  return c;
}

/** Share the club's link with other members (share sheet on phones, copy elsewhere). */
export async function shareClub(c: MyClub): Promise<'shared' | 'copied' | 'failed'> {
  const url = clubLink(c.code);
  const text = `${c.name} is in the Nouveau League. Read with us in the Nouveau app. Club code: ${c.code} (Library > League). Or open:`;
  try {
    if (navigator.share) { await navigator.share({ title: `${c.name} on Nouveau`, text, url }); return 'shared'; }
  } catch (e) { if ((e as Error).name === 'AbortError') return 'failed'; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); return 'copied'; } catch { return 'failed'; }
}
