// Book-of-the-month quizzes, unlocked as the reader progresses.
// Unlock points are a share of the book (0..1), so they work for EPUB readers and for
// members reading elsewhere by page, whatever their edition.
import { get, set, createStore } from 'idb-keyval';
import { useEffect, useState } from 'preact/hooks';
import { bundledQuizzes } from '../data/quizzes';

const store = createStore('nouveau-quiz', 'kv');

/** Every book-of-the-month quiz gives this long per question. Running out counts as a wrong answer. */
export const QUESTION_SECONDS = 20;

export interface QuizQuestion { q: string; options: string[]; answer: number; explanation?: string }
export interface QuizSet {
  id: string;
  bookId: string;
  title: string;          // e.g. "Opening chapters"
  unlockAt: number;       // share of the book read, 0..1
  status: 'approved' | 'draft';
  questions: QuizQuestion[];
}
export interface QuizResult { score: number; total: number; at: number; answers: number[]; first?: { score: number; total: number; at: number; sent?: boolean } }

let remote: QuizSet[] = [];
const listeners = new Set<() => void>();
export function setRemoteQuizzes(q: QuizSet[]) { remote = q; listeners.forEach((l) => l()); }
/** A League club's own quiz sets (Nouveau for clubs); their book ids start with "club:". */
let club: QuizSet[] = [];
export function setClubQuizzes(q: QuizSet[]) { club = q; listeners.forEach((l) => l()); }

/** Sheet quizzes replace bundled ones for the same book. */
export function quizzesFor(bookId: string): QuizSet[] {
  if (bookId.startsWith('club:')) return club.filter((s) => s.bookId === bookId).sort((a, b) => a.unlockAt - b.unlockAt);
  const fromSheet = remote.filter((s) => s.bookId === bookId);
  const list = fromSheet.length ? fromSheet : bundledQuizzes.filter((s) => s.bookId === bookId);
  return [...list].sort((a, b) => a.unlockAt - b.unlockAt);
}
export const findQuiz = (id: string) => [...club, ...remote, ...bundledQuizzes].find((s) => s.id === id);

export async function getResults(): Promise<Record<string, QuizResult>> { return (await get('results', store)) ?? {}; }
export async function setResults(all: Record<string, QuizResult>) { await set('results', all, store); window.dispatchEvent(new Event('nv:quiz-sync')); }
/** Saves the latest attempt and keeps the first attempt, which is the one that counts for the leaderboard. */
export async function saveResult(id: string, r: QuizResult): Promise<{ isFirst: boolean }> {
  const all = await getResults();
  const prev = all[id];
  const isFirst = !prev;
  all[id] = { ...r, first: prev?.first ?? { score: r.score, total: r.total, at: r.at } };
  await set('results', all, store);
  window.dispatchEvent(new Event('nv:quiz'));
  return { isFirst };
}
export async function markSent(id: string) {
  const all = await getResults();
  if (all[id]?.first) { all[id].first!.sent = true; await set('results', all, store); }
}

export function useQuizzes(bookId?: string) {
  const [, tick] = useState(0);
  const [results, setResults] = useState<Record<string, QuizResult>>({});
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    const r = () => getResults().then(setResults);
    listeners.add(l); r(); window.addEventListener('nv:quiz', r);
    return () => { listeners.delete(l); window.removeEventListener('nv:quiz', r); };
  }, []);
  return { sets: bookId ? quizzesFor(bookId) : [], results };
}

/** Parses rows from the sheet's Quizzes tab (sent by the sign-up script) into quiz sets. */
export function parseSheetQuizzes(rows: { book: string; set: string; unlock: string; q: string; a: string; b: string; c: string; d: string; answer: string; explanation: string; status: string }[], bookIdFor: (title: string) => string): QuizSet[] {
  const sets = new Map<string, QuizSet>();
  for (const r of rows) {
    if (!r.q || !r.set) continue;
    const bookId = bookIdFor(r.book);
    const id = `${bookId}:${r.set}`.toLowerCase().replace(/[^a-z0-9:]+/g, '-');
    if (!sets.has(id)) sets.set(id, { id, bookId, title: r.set, unlockAt: Math.min(1, Math.max(0, parseFloat(r.unlock) / 100 || 0)), status: /approved/i.test(r.status) ? 'approved' : 'draft', questions: [] });
    const options = [r.a, r.b, r.c, r.d].filter(Boolean);
    const answer = 'ABCD'.indexOf(String(r.answer).trim().toUpperCase().charAt(0));
    if (options.length >= 2 && answer >= 0 && answer < options.length) sets.get(id)!.questions.push({ q: r.q, options, answer, explanation: r.explanation || undefined });
  }
  return [...sets.values()].filter((s) => s.questions.length);
}
