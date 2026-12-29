// Link between the app and the website sign-up (Google Apps Script web app).
import { get, set, del, createStore } from 'idb-keyval';

const store = createStore('nouveau-member', 'kv');

/** The live script. A preview build sets VITE_API_URL to the TEST script instead (see .github/workflows/build-app.yml). */
const LIVE_API_URL = 'https://script.google.com/macros/s/AKfycbzKDMGCG0GwRc_ql7lI3rtB5hRdDd1UUR1Y4uxx65oL_WmMrgIN527SpT4FGCQPa2XA/exec';
export const API_URL: string = import.meta.env.VITE_API_URL || LIVE_API_URL;
export const GUIDE_URL = 'https://experiencenouveau.com/guide.html';
export const SITE_URL = 'https://experiencenouveau.com';

export interface Member {
  key: string;
  firstName: string;
  city: string;
  pioneer: boolean;
  status: 'member' | 'waitlist';
  since?: string;
  linkedAt: number;
  sample?: boolean;     // preview-only sample member
}

export const getMember = () => get<Member>('member', store);
export async function saveMember(m: Member) { await set('member', m, store); window.dispatchEvent(new Event('nv:member')); }
export async function unlinkMember() { await del('member', store); window.dispatchEvent(new Event('nv:member')); }

async function api<T>(params: Record<string, string>, timeoutMs = 10000): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}?${new URLSearchParams(params)}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally { clearTimeout(t); }
}

/** Fetches the sign-up profile for a member key and stores it. */
export async function linkWithKey(key: string): Promise<Member | null> {
  if (!/^[a-f0-9]{32}$/.test(key)) return null;
  const r = await api<{ ok: boolean; firstName: string; city: string; pioneer: boolean; status: 'member' | 'waitlist'; since?: string }>({ action: 'profile', key });
  if (!r.ok) return null;
  const m: Member = { key, firstName: r.firstName, city: r.city, pioneer: r.pioneer, status: r.status, since: r.since, linkedAt: Date.now() };
  await saveMember(m);
  return m;
}

/** Refreshes a linked profile (name or city may have been corrected in the sheet). */
export async function refreshMember() {
  const m = await getMember();
  if (!m || m.sample || !navigator.onLine) return;
  try { await linkWithKey(m.key); } catch { /* offline or blocked: keep the stored profile */ }
}

/** Signs in with the 6-digit code from the link email (works inside the home-screen app, which can't receive links). */
export async function verifyCode(email: string, code: string): Promise<Member | 'wrong' | 'expired' | 'locked' | null> {
  const r = await api<{ ok: boolean; reason?: string; key?: string; firstName: string; city: string; pioneer: boolean; status: 'member' | 'waitlist'; since?: string }>(
    { action: 'verify', email: email.trim().toLowerCase(), code: code.replace(/\D/g, '') });
  if (!r.ok || !r.key) return r.reason === 'wrong' ? 'wrong' : r.reason === 'expired' ? 'expired' : r.reason === 'locked' ? 'locked' : null;
  const m: Member = { key: r.key, firstName: r.firstName, city: r.city, pioneer: r.pioneer, status: r.status, since: r.since, linkedAt: Date.now() };
  await saveMember(m);
  return m;
}

/** Links this device with a code from another linked device (QR or typed). */
export async function claimPairing(code: string): Promise<Member | 'expired' | null> {
  const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ type: 'pairclaim', code }) });
  const r = await res.json() as { ok: boolean; reason?: string; key?: string; firstName: string; city: string; pioneer: boolean; status: 'member' | 'waitlist'; since?: string };
  if (!r.ok || !r.key) return r.reason === 'expired' ? 'expired' : null;
  const m: Member = { key: r.key, firstName: r.firstName, city: r.city, pioneer: r.pioneer, status: r.status, since: r.since, linkedAt: Date.now() };
  await saveMember(m);
  return m;
}

/** iPhone/iPad Safari, not the home-screen app: the two keep separate data. */
export const inIosBrowser = () => {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches;
  return ios && !standalone;
};

/** Asks the sign-up script to email the member their personal app link. */
export const requestLink = (email: string) => api<{ ok: boolean }>({ action: 'sendlink', email: email.trim().toLowerCase() });

export interface RemoteContent {
  book: { title: string; author: string; blurb?: string; cover?: string };
  clubhouse?: string;
  sessions: { date: string; label: string; time: string; link?: string }[];
  quizzes?: { book: string; set: string; unlock: string; q: string; a: string; b: string; c: string; d: string; answer: string; explanation: string; status: string }[];
  events?: { date: string; time: string; title: string; chapter: string; venue: string; details: string; link: string }[];
  league?: LeagueClub[];
  nextBook?: { title: string; author: string; chosenBy: string } | null;
  leaderboardCloses?: string;
  linkOpen?: boolean;          // false until the App link is set in the sheet (announcement)
  clubsLive?: boolean;         // Nouveau for clubs switched on in the sheet ("Clubs live")
}
export interface LeagueClub { club: string; country: string; city: string; members: string; title: string; points: number; social?: string; format?: string; joined?: number; lid?: string }
export async function fetchContent(): Promise<RemoteContent | null> {
  const r = await api<RemoteContent & { ok: boolean }>({ action: 'content' });
  return r.ok ? r : null;
}
export const getCachedContent = () => get<RemoteContent>('content', store);
export const cacheContent = (c: RemoteContent) => set('content', c, store);

export const sampleMember = (): Member => ({
  key: '0'.repeat(32), firstName: 'Abdulalim', city: 'Abuja', pioneer: true, status: 'member', since: '2026-12-01', linkedAt: Date.now(), sample: true,
});
