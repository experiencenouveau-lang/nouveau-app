// Club catalogue. Bundled for offline use, then refreshed from the website's
// Settings sheet (same source as the website and the emails).
import { useEffect, useState } from 'preact/hooks';
import { LeagueClub, RemoteContent, cacheContent, fetchContent, getCachedContent } from './member';
import { parseSheetQuizzes, setRemoteQuizzes } from './quiz';

export interface Session { date: string; label: string; time?: string; details?: string; link?: string }   // date: YYYY-MM-DD; link: the session's own Clubhouse room
export interface CatalogueBook {
  id: string;
  shelf: 'nouveau' | 'league';
  title: string;
  author: string;
  month: string;
  blurb: string;
  coverUrl?: string;
  sessions: Session[];
  current?: boolean;
}

export const DEFAULT_CLUBHOUSE = 'https://www.clubhouse.com/i/the-secret-lives-of-baba-segis-wives/DQPda9GP';

const bundled: CatalogueBook[] = [
  {
    id: 'baba-segi',
    shelf: 'nouveau',
    title: "The Secret Lives of Baba Segi's Wives",
    author: 'Lola Shoneyin',
    month: 'December 2026',
    blurb: 'Four wives, one husband and a household full of secrets. Read it, watch the film adaptation, then come and talk about both.',
    coverUrl: 'baba-segi-cover.jpg',
    current: true,
    sessions: [
      { date: '2026-12-13', label: 'Silent reading', time: '8:45 PM WAT' },
      { date: '2026-12-20', label: 'Read-aloud day', time: '8:45 PM WAT', details: 'Chapters 16 to 19, read by Tobi, Rahma, Biebs and Tobi', link: 'https://www.clubhouse.com/i/secret-lives-of-baba-segis-wives-read-aloud/RerQvEBx' },
      { date: '2026-12-26', label: 'First meet' },
    ],
  },
];

/* ---------- dates and times ---------- */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');
export const todayIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "Sun 13 Dec" (sheet display text) to YYYY-MM-DD, choosing the year nearest to today. */
export function parseSheetDate(text: string, now = new Date()): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const m = text.match(/(\d{1,2})\s+([A-Za-z]{3})/) || text.match(/([A-Za-z]{3})[a-z]*\s+(\d{1,2})/);
  if (!m) return null;
  const [day, mon] = /\d/.test(m[1]) ? [Number(m[1]), m[2]] : [Number(m[2]), m[1]];
  const mi = MONTHS.indexOf(mon.slice(0, 3).toLowerCase());
  if (mi < 0) return null;
  let best = '', bestDiff = Infinity;
  for (const y of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
    const diff = Math.abs(new Date(y, mi, day).getTime() - now.getTime());
    if (diff < bestDiff) { bestDiff = diff; best = `${y}-${pad(mi + 1)}-${pad(day)}`; }
  }
  return best;
}

/** The exact moment of a session, when its time is known ("8:45 PM WAT"; WAT is UTC+1). */
export function sessionStart(s: Session): Date | null {
  const m = s.time?.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*(WAT)?/i);
  if (!m) return null;
  let h = Number(m[1]) % 12; if (m[3].toUpperCase() === 'PM') h += 12;
  const [y, mo, d] = s.date.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h - 1, Number(m[2] ?? 0)));
}

const userOffsetMin = () => -new Date().getTimezoneOffset();

/** Session time in the reader's own time zone, plus WAT for reference when they differ. */
export function sessionTimeLabel(s: Session): { local: string; wat?: string } {
  const start = sessionStart(s);
  if (!start) return { local: s.time || 'Time to be announced' };
  if (userOffsetMin() === 60) return { local: s.time! };
  const local = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZoneName: 'short' }).format(start);
  const dayDiff = new Date(start).toLocaleDateString('en-CA') !== s.date ? ` (${formatDate(new Date(start).toLocaleDateString('en-CA'))})` : '';
  return { local: local.replace(/\s?am/i, ' AM').replace(/\s?pm/i, ' PM') + dayDiff, wat: s.time };
}

/** Google Calendar template link (works on every device without a download). */
export function calendarUrl(s: Session, book: CatalogueBook, clubhouse: string): string | null {
  const start = sessionStart(s);
  if (!start) return null;
  const end = new Date(start.getTime() + 75 * 60000);
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Nouveau: ${s.label}`,
    dates: `${f(start)}/${f(end)}`,
    details: `${book.title} by ${book.author}\nJoin on Clubhouse: ${clubhouse}`,
    location: 'Clubhouse, Experience Nouveau room',
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', opts);
}

/* ---------- reading plan ---------- */

export interface Milestone { by: string; label: string; target: number }

/** Spreads the book evenly across the month's sessions, finishing by the last one. */
export function readingPlan(book: CatalogueBook): Milestone[] {
  const n = book.sessions.length;
  return book.sessions.map((s, i) => ({ by: s.date, label: s.label, target: Math.round(((i + 1) / n) * 100) / 100 }));
}

export function planStatus(book: CatalogueBook, progress: number, today = todayIso()) {
  const plan = readingPlan(book);
  const next = plan.find((m) => m.by >= today) ?? plan[plan.length - 1];
  if (!next) return null;
  const gap = progress - next.target;
  const state = progress >= 1 ? 'done' : gap >= -0.02 ? 'on-track' : gap >= -0.15 ? 'close' : 'behind';
  return { next, state, plan } as const;
}

/* ---------- live catalogue ---------- */

function slug(t: string) { return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); }

export function mergeRemote(base: CatalogueBook[], r: RemoteContent | null | undefined): CatalogueBook[] {
  if (!r?.book?.title) return base;
  const sessions: Session[] = r.sessions
    .map((s) => {
      // "Read-aloud day (Chapters 16 to 19, read by …)": the part in brackets shows as a second line.
      const m = s.label.match(/^(.*?)\s*\((.+)\)\s*$/);
      return { date: parseSheetDate(s.date) ?? '', label: m ? m[1] : s.label, details: m ? m[2] : undefined,
        time: /announced/i.test(s.time) ? undefined : s.time, link: /^https:\/\//.test(s.link || '') ? s.link : undefined };
    })
    .filter((s) => s.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const existing = base.find((b) => b.title.toLowerCase() === r.book.title.toLowerCase());
  const month = sessions[0] ? formatDate(sessions[0].date, { month: 'long', year: 'numeric' }) : existing?.month ?? '';
  const live: CatalogueBook = {
    id: existing?.id ?? slug(r.book.title),
    shelf: 'nouveau',
    title: r.book.title,
    author: r.book.author,
    month,
    blurb: r.book.blurb || existing?.blurb || '',
    coverUrl: r.book.cover || existing?.coverUrl,
    sessions: sessions.length ? sessions : existing?.sessions ?? [],
    current: true,
  };
  return [live, ...base.filter((b) => b.id !== live.id).map((b) => ({ ...b, current: false }))];
}

let catalogue: CatalogueBook[] = bundled;
let clubhouse = DEFAULT_CLUBHOUSE;

export interface ClubEvent { date: string; time?: string; title: string; chapter: string; venue?: string; details?: string; link?: string }
let events: ClubEvent[] = [];
let league: LeagueClub[] = [];
let nextBook: RemoteContent['nextBook'] = null;
let closesRemote = '';
let clubsLive = false;
const listeners = new Set<() => void>();
function apply(r: RemoteContent | null | undefined) {
  catalogue = mergeRemote(bundled, r);
  if (r?.clubhouse) clubhouse = r.clubhouse;
  events = (r?.events ?? []).map((e) => ({ ...e, date: parseSheetDate(e.date) ?? '', chapter: e.chapter || 'All' })).filter((e) => e.date).sort((a, b) => a.date.localeCompare(b.date));
  league = r?.league ?? [];
  nextBook = r?.nextBook ?? null;
  closesRemote = r?.leaderboardCloses ?? '';
  clubsLive = !!r?.clubsLive;
  if (r?.quizzes?.length) {
    const idFor = (title: string) => catalogue.find((b) => b.title.toLowerCase() === title.trim().toLowerCase())?.id ?? slug(title);
    setRemoteQuizzes(parseSheetQuizzes(r.quizzes, idFor));
  }
  listeners.forEach((l) => l());
}

/** Loads cached content immediately, then refreshes from the sheet when online. */
export async function initCatalogue() {
  apply(await getCachedContent());
  if (!navigator.onLine) return;
  try {
    const r = await fetchContent();
    if (r) { await cacheContent(r); apply(r); }
  } catch { /* offline or blocked by the host: keep bundled or cached content */ }
}

/** Id of Nouveau's current book of the month, if any. */
export const currentBookId = () => catalogue.find((b) => b.current)?.id;

/** The title the sheet uses for a catalogue book id (falls back to the id). */
export const bookTitleFor = (id: string) => catalogue.find((b) => b.id === id)?.title ?? id;

export function useCatalogue() {
  const [, tick] = useState(0);
  useEffect(() => { const l = () => tick((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const current = catalogue.find((c) => c.current);
  return { catalogue, clubhouse, current, events, league, nextBook, clubsLive, closes: closesRemote || (current ? leaderboardCloses(current) : '') };
}

export function nextSession(list = catalogue, today = todayIso()) {
  return list.flatMap((b) => b.sessions.map((s) => ({ ...s, book: b })))
    .filter((s) => s.date >= today && sessionState(s) !== 'done').sort((a, b) => a.date.localeCompare(b.date))[0];
}

/** A session is on from its start for an hour, then done. One without a time is done after its day. */
export function sessionState(s: Session, now = Date.now()): 'upcoming' | 'live' | 'done' {
  const start = sessionStart(s);
  if (start) {
    const t = start.getTime();
    return now >= t + 3600000 ? 'done' : now >= t ? 'live' : 'upcoming';
  }
  const [y, m, d] = s.date.split('-').map(Number);
  return now >= new Date(y, m - 1, d + 1).getTime() ? 'done' : 'upcoming';
}

const nameOf = (s: Session) => s.label.replace(/\s+day$/i, '');
const mondayOf = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); };

/** "Silent reading is done, look forward to read-aloud next weekend." for the latest finished session. */
export function doneNotice(sessions: Session[], now = Date.now()): { after: Session; text: string } | null {
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  const done = sorted.filter((s) => sessionState(s, now) === 'done');
  const last = done[done.length - 1];
  if (!last) return null;
  const next = sorted.find((s) => sessionState(s, now) !== 'done');
  const first = nameOf(last).charAt(0).toUpperCase() + nameOf(last).slice(1);
  if (!next) return { after: last, text: `${first} is done. See you at the next session.` };
  const today = new Date(now), [y, m, d] = next.date.split('-').map(Number), day = new Date(y, m - 1, d);
  const days = Math.round((day.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86400000);
  const weekend = day.getDay() === 0 || day.getDay() === 6;
  const weeks = Math.round((mondayOf(day) - mondayOf(today)) / (7 * 86400000));
  const start = sessionStart(next);
  const when = days === 0 ? (start && start.getHours() >= 17 ? 'tonight' : 'today')
    : days === 1 ? 'tomorrow'
    : weekend && weeks === 0 ? 'this weekend'
    : weekend && weeks === 1 ? 'next weekend'
    : `on ${formatDate(next.date)}`;
  return { after: last, text: `${first} is done, look forward to ${nameOf(next).toLowerCase()} ${when}.` };
}

/** The leaderboard for a book closes at the end of its last session day (local time). */
export function leaderboardCloses(book: CatalogueBook): string {
  const last = book.sessions[book.sessions.length - 1];
  if (!last) return '';
  const [y, m, d] = last.date.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59).toISOString();
}

/** Review 17: one anonymous tick per browser per session, sent within 48 hours after the latest session ended.
 *  Counts only: the script picks the session itself. */
export function lateTick(s: Session, url: string, now = Date.now()) {
  const st = sessionStart(s), [y, m, d] = s.date.split('-').map(Number);
  const end = st ? st.getTime() + 3600000 : new Date(y, m - 1, d + 1).getTime();
  if (now < end || now - end > 48 * 3600000) return;
  const id = `${s.date} ${s.label}`;
  try { if (localStorage.getItem('nv-late') === id) return; localStorage.setItem('nv-late', id); } catch { return; }
  fetch(`${url}?action=late`).catch(() => {});
}
