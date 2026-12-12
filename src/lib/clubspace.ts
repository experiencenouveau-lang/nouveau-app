// Nouveau for clubs: each League club's own space in the app (its book, events, quizzes, leaderboard),
// the host's tools, and the Open League table. Data lives in the sign-up script ("League clubs",
// "Club events", "Club quizzes", "Club progress", "Club scores" tabs). Clubs set a book's details;
// they never upload or share book files: each reader adds their own copy or logs pages.
import { useEffect, useState } from 'preact/hooks';
import { get, set, del, createStore } from 'idb-keyval';
import { API_URL } from './member';
import { STAGING } from './track';
import { deviceId, getClub } from './leagueclub';
import { parseSheetQuizzes, QuizSet, setClubQuizzes } from './quiz';
import type { Book } from './db';

declare global { interface Window { CLUBS_API_URL?: string } }
const store = createStore('nouveau-clubs', 'kv');
/** Testing builds point at a stand-in (window.CLUBS_API_URL) so they never touch real clubs. */
const api = () => window.CLUBS_API_URL || (STAGING ? '' : API_URL);

/** Nouveau for clubs is switched on (this branch). Turning it off hides the Open League and host tools. */
export const CLUBS_ON = true;

export const HOST_RE = /^[A-HJ-NP-Z2-9]{12}$/;
export const ACCENTS = ['#28326F', '#E07A2E', '#44A8DE', '#1F8A70', '#B23A48', '#7A4EAB', '#C9962B', '#2B2B2B'];

export interface ClubBrand { code: string; name: string; city: string; country: string; tagline: string; accent: string; logo: string; visible: boolean; joined?: number; points?: number }
export interface ClubBook { title: string; author: string; cover: string; starts: string; ends: string }
export interface ClubEventItem { id: string; date: string; time: string; title: string; venue: string; details: string; link: string }
export interface ClubRank { rank: number; name: string; score: number; total: number; sets: number; keyHash: string }
interface QuizRow { book: string; set: string; unlock: string; q: string; a: string; b: string; c: string; d: string; answer: string; explanation: string; status: string }
export interface ClubSpace { ok: boolean; club: ClubBrand; book: ClubBook | null; events: ClubEventItem[]; quizzes: QuizRow[]; leaderboard: ClubRank[] }
export interface HostView { ok: boolean; reason?: string; club: ClubBrand; book: ClubBook | null; events: ClubEventItem[]; leaderboard: ClubRank[]; memberLink: string;
  quizSets: { set: string; unlock: string; questions: number; shared: boolean; from: string }[];
  members: { name: string; joined: number; progress: number | null; updated: number | null }[] }
export interface OpenRow { rank: number; name: string; city: string; country: string; accent: string; logo: string; readers: number; quizzes: number; events: number; points: number; joined: number; nouveau?: boolean }
export interface BankSet { id: string; set: string; by: string; questions: number; unlock: string }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The library/quiz id for a club's book, so a member's copy, its progress and its quizzes line up. */
export const clubBookId = (code: string, title: string) => `club:${code.toLowerCase()}:${slug(title)}`;
export const isClubQuiz = (id: string) => id.startsWith('club:');
/** True when a library book (by title) is the club book behind this id, e.g. a copy added before joining. */
export const matchesClubBook = (bookId: string, title: string) => bookId.startsWith('club:') && bookId.endsWith(':' + slug(title));

async function getJson(params: Record<string, string>) {
  const url = api(); if (!url) return { ok: false };
  const res = await fetch(`${url}?${new URLSearchParams(params)}`);
  return res.json();
}
async function post(body: Record<string, unknown>) {
  const url = api(); if (!url) return { ok: false, reason: 'offline' };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return res.json();
}

function quizSetsFor(space: ClubSpace): QuizSet[] {
  if (!space.book) return [];
  const id = clubBookId(space.club.code, space.book.title);
  return parseSheetQuizzes(space.quizzes, () => id);
}

/* ---------- members ---------- */

/** The member's club space: cached on the device, refreshed when online. */
export function useClubSpace(code?: string) {
  const [space, setSpace] = useState<ClubSpace | null>(null);
  useEffect(() => {
    if (!code) { setSpace(null); setClubQuizzes([]); return; }
    let live = true;
    const apply = (s: ClubSpace) => { if (!live) return; setSpace(s); setClubQuizzes(quizSetsFor(s)); };
    get<ClubSpace>(`space:${code}`, store).then((s) => s && apply(s));
    getJson({ action: 'clubspace', code }).then((s) => { if (s?.ok) { apply(s); set(`space:${code}`, s, store); } }).catch(() => { /* offline: cached copy */ });
    return () => { live = false; };
  }, [code]);
  return space;
}

/** Called once at start-up so club quizzes resolve on the quiz screen even before the Club tab opens. */
export async function primeClubQuizzes() {
  const c = await getClub();
  if (!c) return;
  const s = await get<ClubSpace>(`space:${c.code}`, store);
  if (s) setClubQuizzes(quizSetsFor(s));
}

/** Shares the member's progress on the club book with the host (once per whole-percent change). */
export async function syncClubProgress(code: string, book: Book, name: string) {
  const pct = Math.round(book.progress * 100), key = `sent:${book.catalogueId}`;
  if ((await get<number>(key, store)) === pct) return;
  try {
    const r = await post({ type: 'clubprogress', code, device: await deviceId(), name: name.slice(0, 40), book: book.title, progress: book.progress });
    if (r?.ok) await set(key, pct, store);
  } catch { /* try again next time */ }
}

export async function submitClubScore(quiz: QuizSet, bookTitle: string, score: number, total: number, name: string) {
  const c = await getClub();
  if (!c) return { ok: false };
  return post({ type: 'clubscore', code: c.code, device: await deviceId(), name: name.slice(0, 40), book: bookTitle, set: quiz.title, score, total });
}

/* ---------- Open League and the shared quiz bank ---------- */

export async function fetchOpenTable(): Promise<{ days: number; table: OpenRow[] } | null> {
  try {
    const j = await getJson({ action: 'opentable' });
    if (j?.ok) { await set('open', j, store); return j; }
  } catch { /* offline */ }
  return (await get('open', store)) ?? null;
}
export async function fetchQuizBank(book: string): Promise<BankSet[]> {
  try { const j = await getJson({ action: 'quizbank', book }); return j?.ok ? j.sets : []; } catch { return []; }
}

/* ---------- hosts ---------- */

export const getHostCode = () => get<string>('host', store);
export async function forgetHost() { await del('host', store); window.dispatchEvent(new Event('nv:host')); }

/** Checks a host code with the script and keeps it on this device if it is valid. */
export async function signInHost(code: string): Promise<HostView | null> {
  code = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!HOST_RE.test(code)) return null;
  const v = await post({ type: 'hostget', host: code });
  if (!v?.ok) return null;
  await set('host', code, store);
  window.dispatchEvent(new Event('nv:host'));
  return v;
}

/** Any host action; returns the refreshed host view (or { ok:false, reason }). */
export async function hostAction(body: Record<string, unknown>): Promise<HostView> {
  const host = await getHostCode();
  if (!host) return { ok: false, reason: 'Not signed in as host' } as HostView;
  const v = await post({ ...body, host });
  if (v?.ok) {
    const c = await getClub();                    // the host's own club page refreshes too
    if (c && c.code === v.club.code) await del(`space:${c.code}`, store);
  }
  return v;
}

export function useHostCode() {
  const [h, setH] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const load = () => getHostCode().then((x) => setH(x ?? null));
    load(); window.addEventListener('nv:host', load);
    return () => window.removeEventListener('nv:host', load);
  }, []);
  return h;
}

/** Shrinks a chosen logo to a small square (max 160px) so it fits in the sheet and loads instantly. */
export async function logoDataUrl(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height), size = Math.min(160, side);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  let q = 0.85, url = c.toDataURL('image/jpeg', q);
  while (url.length > 38000 && q > 0.4) { q -= 0.15; url = c.toDataURL('image/jpeg', q); }
  return url;
}

/** Readable text colour on a club's accent. */
export function onAccent(hex: string) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 165 ? '#1B2150' : '#FFFFFF';
}
