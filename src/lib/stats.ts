// Anonymous reading stats (opt-in, off by default). Once a week the app sends counts only:
// whether this reader read, how far they are in Nouveau's book of the month (in quarters), quizzes taken,
// and whether they're in a club. A random reader id (not the member key or device id) lets weeks be compared.
import { get, set, createStore } from 'idb-keyval';
import { API_URL } from './member';
import { STAGING } from './track';
import { getBooks, getSettings } from './db';
import { getResults } from './quiz';
import { getClub } from './leagueclub';

const store = createStore('nouveau', 'kv');

function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear(), w = Math.ceil(((+t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
async function readerId() {
  let id = await get<string>('statsReader', store);
  if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join(''); await set('statsReader', id, store); }
  return id;
}

/** Sends this week's counts if the member opted in. Safe to call often: at most once a day. */
export async function sendStats(currentBookId?: string) {
  const s = await getSettings();
  if (!s.shareStats || STAGING || !navigator.onLine) return;
  const today = new Date().toDateString();
  if ((await get<string>('statsSent', store)) === today) return;
  const [books, results, club] = await Promise.all([getBooks(), getResults(), getClub()]);
  const week = Date.now() - 7 * 864e5;
  const mine = currentBookId ? books.find((b) => b.catalogueId === currentBookId) : undefined;
  const body = {
    type: 'stats', reader: await readerId(), week: isoWeek(),
    active: books.some((b) => (b.lastReadAt ?? 0) > week),
    book: currentBookId ?? '', progress: mine ? Math.floor(mine.progress * 4) * 25 : 0,
    quizzes: Object.values(results).filter((r) => r.at > week).length,
    club: !!club,
  };
  try {
    const r = await (await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })).json();
    if (r?.ok) await set('statsSent', today, store);
  } catch { /* try again next time */ }
}
