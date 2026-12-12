// Book ratings and short reviews, shared with every reader through the sign-up script ("Reviews" tab).
// One review per reader per book. The testing copy's reviews are kept apart from live ones.
import { API_URL, getMember } from './member';
import { STAGING, trackEvent } from './track';
import { deviceId, getClub } from './leagueclub';
import { chapterFor } from './clubapi';

export interface Review { name: string; from: string; rating: number; text: string; date: string; mine: boolean }
export interface BookReviews { count: number; avg: number; reviews: Review[]; own: { rating: number; text: string; hidden: boolean } | null }
export const MAX_REVIEW = 280;

/** Same normalisation as the script, so editions with small title differences share reviews. */
export function bookKey(title: string, author: string) {
  const norm = (s: string) => (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/^(the|a|an) /, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const t = norm(title), a = norm(author);
  return t ? `${t}|${a}`.slice(0, 160) : '';
}

export async function fetchReviews(title: string, author: string): Promise<BookReviews | null> {
  const book = bookKey(title, author);
  if (!book) return null;
  const q = new URLSearchParams({ action: 'reviews', book, device: await deviceId() });
  if (STAGING) q.set('test', '1');
  const j = await (await fetch(`${API_URL}?${q}`)).json();
  return j.ok ? j : null;
}

/** Posts (or updates) this reader's rating and review. rating 0 removes it. */
export async function postReview(title: string, author: string, rating: number, text: string, name: string): Promise<BookReviews | null> {
  const [m, club] = await Promise.all([getMember(), getClub()]);
  const from = club?.name || (m ? chapterFor(m.city)?.city || m.city : '') || '';
  const body = {
    type: 'review', title, author, rating, text: text.trim().slice(0, MAX_REVIEW), name: name.trim().slice(0, 40) || 'A reader', from,
    device: await deviceId(), key: m && !m.sample ? m.key : '', test: STAGING,
  };
  const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const j = await res.json();
  if (j?.reason === 'members only') throw new Error('members only');
  trackEvent(rating ? 'review_posted' : 'review_removed', `${rating}${text.trim() ? '+text' : ''}`);
  return j.ok ? j : null;
}
