// Shared club features: quiz scores, the monthly leaderboard and the King/Queen's book pick.
// Live members talk to the sign-up script; the testing copy talks to the staging tracker,
// so testing never touches real member data.
import { API_URL, getMember } from './member';
import { STAGING, tester, testerName } from './track';
import { getSettings } from './db';
import { findQuiz, getResults, markSent } from './quiz';
import { bookTitleFor } from './catalogue';

const endpoint = () => (STAGING ? window.STAGING_TRACK_URL || '' : API_URL);

export interface Ranked { rank: number; name: string; city: string; score: number; total: number; sets: number; keyHash: string }
export interface Leaderboard { ok: boolean; book: string; final: boolean; closes: string; top: Ranked[]; crown: { name: string; title: 'King' | 'Queen'; nextTitle: string; nextAuthor: string } | null }

/** Who is playing: the member key (live) or the tester name (testing copy). Guests cannot rank. */
export async function identity(): Promise<{ id: string; name: string; city: string } | null> {
  const [m, s] = await Promise.all([getMember(), getSettings()]);
  if (STAGING) {
    if (!tester || tester === 'unknown') return null;
    return { id: tester, name: s.name?.trim() || m?.firstName || testerName, city: m?.city || '' };
  }
  if (!m || m.sample) return null;
  return { id: m.key, name: s.name?.trim() || m.firstName, city: m.city };
}

/** Same short hash the scripts publish, so the app can spot "you" without exposing anyone's key. */
export async function myHash(id: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('nv:' + id));
  let bin = ''; new Uint8Array(buf).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 12);
}

async function post(body: Record<string, unknown>): Promise<any> {
  const url = endpoint();
  if (!url) return { ok: false };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  try { return await res.json(); } catch { return { ok: res.ok }; }
}

export async function submitScore(book: string, set: string, score: number, total: number) {
  const me = await identity();
  if (!me) return { ok: false, reason: 'guest' };
  return post(STAGING
    ? { type: 'score', tester: me.id, name: me.name, city: me.city, book, set, score, total }
    : { type: 'score', key: me.id, name: me.name, book, set, score, total });
}

let resending = false;
/** Sends first-attempt scores that never reached the leaderboard (offline, or a busy moment such as a trivia night). */
export async function resendScores() {
  if (resending || !navigator.onLine) return;
  resending = true;
  try {
    if (!(await identity())) return;
    const all = await getResults();
    let sent = 0;
    for (const [id, r] of Object.entries(all)) {
      if (!r.first || r.first.sent || id.startsWith('club:')) continue;
      const quiz = findQuiz(id);
      if (!quiz) continue;
      try {
        const res = await submitScore(bookTitleFor(quiz.bookId), quiz.title, r.first.score, r.first.total);
        if (res?.ok) { await markSent(id); sent++; }
      } catch { /* try again next time */ }
    }
    if (sent) window.dispatchEvent(new Event('nv:quiz'));      // leaderboards on screen refresh
  } finally { resending = false; }
}

/** One quick retry with a random pause, so a room of players doesn't retry in lockstep. */
export async function submitScoreWithRetry(book: string, set: string, score: number, total: number) {
  try { const r = await submitScore(book, set, score, total); if (r?.ok || r?.reason === 'guest') return r; } catch { /* retry below */ }
  await new Promise((ok) => setTimeout(ok, 1500 + Math.random() * 3500));
  return submitScore(book, set, score, total);
}

export async function fetchLeaderboard(book: string, closes: string): Promise<Leaderboard | null> {
  const url = endpoint();
  if (!url) return null;
  const res = await fetch(`${url}?${new URLSearchParams({ action: 'leaderboard', book, closes })}`);
  const j = await res.json();
  return j.ok ? j : null;
}

export async function submitPick(book: string, title: 'King' | 'Queen', nextTitle: string, nextAuthor: string, closes: string) {
  const me = await identity();
  if (!me) return { ok: false, reason: 'guest' };
  return post(STAGING
    ? { type: 'pick', tester: me.id, name: me.name, book, title, nextTitle, nextAuthor, closes }
    : { type: 'pick', key: me.id, name: me.name, title, nextTitle, nextAuthor });
}

/* ---------- chapters ---------- */

export const CHAPTERS: { city: string; country: string; match: RegExp }[] = [
  { city: 'Lagos', country: 'Nigeria', match: /lagos|ikeja|lekki|yaba|ikoyi|victoria island|surulere/i },
  { city: 'Abuja', country: 'Nigeria', match: /abuja|fct|garki|wuse|maitama|gwarinpa|asokoro/i },
  { city: 'Kaduna', country: 'Nigeria', match: /kaduna|zaria/i },
  { city: 'Ilorin', country: 'Nigeria', match: /ilorin|kwara/i },
  { city: 'London', country: 'United Kingdom', match: /london/i },
  { city: 'Birmingham', country: 'United Kingdom', match: /birmingham/i },
  { city: 'Ottawa', country: 'Canada', match: /ottawa/i },
  { city: 'Toronto', country: 'Canada', match: /toronto|mississauga|brampton|scarborough/i },
  { city: 'Philadelphia', country: 'United States', match: /philadelphia|philly/i },
  { city: 'Miami', country: 'United States', match: /miami/i },
  { city: 'Berlin', country: 'Germany', match: /berlin/i },
];

/** The member's chapter from the city they gave at sign-up, or null for online-only. */
export function chapterFor(city?: string) {
  if (!city) return null;
  return CHAPTERS.find((c) => c.match.test(city)) ?? null;
}
