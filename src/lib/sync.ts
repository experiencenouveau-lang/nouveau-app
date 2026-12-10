// Account sync: the member's reading data follows them to every device they link.
// What travels: library list and positions, finished books, deletions, settings that matter across devices,
// reading minutes, quiz results and the passport photo. Book and audio files never leave the device.
// The sign-up script stores one JSON document per member with a revision number; this module merges.
import { useEffect, useState } from 'preact/hooks';
import {
  Book, Photo, ReadingLog, SYNCED_SETTINGS, applySyncedSettings, dropLocalFile, getBooks, getLog, getPhoto, getSettings,
  getSettingsU, getTomb, saveBooks, setLog, setTomb, savePhoto,
} from './db';
import { QuizResult, getResults, setResults } from './quiz';
import { API_URL, getMember } from './member';
import { STAGING } from './track';

export interface SyncDoc {
  v: 1;
  books: Record<string, Book>;
  tomb: Record<string, number>;
  settings: { data: Record<string, unknown>; u: number };
  log: ReadingLog;
  quiz: Record<string, QuizResult>;
  photo: Photo;
}

const LOCAL_ONLY_BOOK = ['hasCover'] as const;

/** Merges two documents. Same rules on every device, so all devices end up identical. */
export function mergeDocs(a: SyncDoc, b: SyncDoc): SyncDoc {
  const tomb: Record<string, number> = { ...a.tomb };
  for (const [id, t] of Object.entries(b.tomb)) tomb[id] = Math.max(tomb[id] ?? 0, t);
  const books: Record<string, Book> = {};
  for (const id of new Set([...Object.keys(a.books), ...Object.keys(b.books)])) {
    const x = a.books[id], y = b.books[id];
    const pick = !x ? y : !y ? x : (y.u ?? 0) > (x.u ?? 0) ? y : x;
    if ((tomb[id] ?? 0) >= (pick.u ?? pick.addedAt ?? 0)) continue;   // deleted after its last change
    books[id] = pick;
  }
  for (const id of Object.keys(tomb)) if (books[id]) delete tomb[id];  // re-added later: keep it, drop the marker
  const log: ReadingLog = { ...a.log };
  for (const [d, m] of Object.entries(b.log)) log[d] = Math.max(log[d] ?? 0, m);
  const quiz: Record<string, QuizResult> = { ...a.quiz };
  for (const [id, r] of Object.entries(b.quiz)) {
    const q = quiz[id];
    if (!q) { quiz[id] = r; continue; }
    const latest = r.at > q.at ? r : q;
    const firsts = [q.first, r.first].filter(Boolean).sort((m, n) => m!.at - n!.at);
    const first = firsts[0] ? { ...firsts[0]!, sent: !!(q.first?.sent || r.first?.sent) } : undefined;
    quiz[id] = { ...latest, first };
  }
  return {
    v: 1, books, tomb, log, quiz,
    settings: b.settings.u > a.settings.u ? b.settings : a.settings,
    photo: b.photo.u > a.photo.u ? b.photo : a.photo,
  };
}

async function localDoc(): Promise<SyncDoc> {
  const [list, tomb, s, su, log, quiz, photo] = await Promise.all([getBooks(), getTomb(), getSettings(), getSettingsU(), getLog(), getResults(), getPhoto()]);
  const books: Record<string, Book> = {};
  for (const b of list) {
    const c: Book = { ...b, u: b.u ?? b.addedAt };
    for (const k of LOCAL_ONLY_BOOK) delete (c as any)[k];
    books[b.id] = c;
  }
  const data: Record<string, unknown> = {};
  for (const k of SYNCED_SETTINGS) if (s[k] !== undefined) data[k] = s[k];
  return { v: 1, books, tomb, settings: { data, u: su }, log, quiz, photo };
}

const emptyDoc = (): SyncDoc => ({ v: 1, books: {}, tomb: {}, settings: { data: {}, u: 0 }, log: {}, quiz: {}, photo: { data: '', u: 0 } });

/** Stable JSON (sorted keys) so two equal documents compare equal. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => (v as any)[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stable((v as any)[k])).join(',')}}`;
  return JSON.stringify(v);
}

let applying = false;
async function applyDoc(doc: SyncDoc, before: SyncDoc) {
  applying = true;
  try {
    const local = await getBooks();
    const byId = new Map(local.map((b) => [b.id, b]));
    const next = Object.values(doc.books).map((b) => ({ ...b, hasCover: byId.get(b.id)?.hasCover ?? false }))
      .sort((x, y) => (x.addedAt ?? 0) - (y.addedAt ?? 0));
    if (stable(Object.values(before.books)) !== stable(Object.values(doc.books))) await saveBooks(next);
    for (const b of local) if (!doc.books[b.id]) await dropLocalFile(b.id);
    await setTomb(doc.tomb);
    if (doc.settings.u > before.settings.u) await applySyncedSettings({ ...(await getSettings()), ...doc.settings.data }, doc.settings.u);
    if (stable(doc.log) !== stable(before.log)) await setLog(doc.log);
    if (stable(doc.quiz) !== stable(before.quiz)) await setResults(doc.quiz);
    if (doc.photo.u > before.photo.u) await savePhoto(doc.photo.data, doc.photo.u);
  } finally { applying = false; }
}

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return res.json();
}

export interface SyncState { status: 'off' | 'idle' | 'syncing' | 'ok' | 'error' | 'offline'; at?: number; error?: string }
let state: SyncState = { status: 'off' };
const subs = new Set<(s: SyncState) => void>();
function setState(s: SyncState) {
  state = s;
  try { if (s.at) localStorage.setItem('nv_sync_at', String(s.at)); } catch { /* storage blocked */ }
  subs.forEach((f) => f(s));
}

/** Who can sync: linked members (not the preview sample, not the testing copy). */
export async function syncKey(): Promise<string | null> {
  if (STAGING) return null;
  const m = await getMember();
  return m && !m.sample && /^[a-f0-9]{32}$/.test(m.key) ? m.key : null;
}

let running: Promise<void> | null = null;
let again = false;
export function syncNow(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do { again = false; await syncOnce(); } while (again);
    } finally { running = null; }
  })();
  return running;
}

async function syncOnce() {
  const key = await syncKey();
  if (!key) { setState({ status: 'off' }); return; }
  if (!navigator.onLine) { setState({ ...state, status: 'offline' }); return; }
  setState({ ...state, status: 'syncing' });
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const remote = await post<{ ok: boolean; rev: number; data: string | null }>({ type: 'syncget', key });
      if (!remote.ok) throw new Error('refused');
      const server: SyncDoc = remote.data ? { ...emptyDoc(), ...JSON.parse(remote.data) } : emptyDoc();
      const local = await localDoc();
      const merged = mergeDocs(local, server);
      await applyDoc(merged, local);
      if (remote.data && stable(merged) === stable(server)) { setState({ status: 'ok', at: Date.now() }); return; }
      const put = await post<{ ok: boolean; rev?: number; conflict?: boolean; reason?: string }>({ type: 'syncput', key, rev: remote.rev, data: JSON.stringify(merged) });
      if (put.ok) { setState({ status: 'ok', at: Date.now() }); return; }
      if (!put.conflict) throw new Error(put.reason || 'refused');
      // another device saved in between: merge again with its version
    }
    throw new Error('busy');
  } catch (e) {
    setState({ status: navigator.onLine ? 'error' : 'offline', at: state.at, error: String((e as Error).message || e) });
  }
}

let timer: number | undefined, due = 0;
export function scheduleSync(delay = 2500) {
  if (applying) return;
  const at = Date.now() + delay;
  if (timer !== undefined && due <= at) return;          // an earlier sync is already planned
  clearTimeout(timer); due = at;
  timer = window.setTimeout(() => { timer = undefined; syncNow(); }, delay);
}

/** Starts sync: on open, when the app comes back to the front, when back online, and shortly after any change. */
export function startSync() {
  // Page turns change the book constantly while reading, so those wait longer; other changes go out quickly.
  window.addEventListener('nv:books', () => scheduleSync(20000));
  window.addEventListener('nv:log', () => scheduleSync(60000));
  for (const ev of ['nv:settings', 'nv:quiz', 'nv:photo']) window.addEventListener(ev, () => scheduleSync());
  window.addEventListener('nv:member', () => scheduleSync(300));
  window.addEventListener('online', () => scheduleSync(500));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSync(300);
    else if (timer !== undefined) { clearTimeout(timer); timer = undefined; syncNow(); }   // leaving the app: send pending changes now
  });
  window.setInterval(() => { if (document.visibilityState === 'visible') scheduleSync(0); }, 5 * 60 * 1000);
  try { const at = Number(localStorage.getItem('nv_sync_at')); if (at) state = { status: 'idle', at }; } catch { /* storage blocked */ }
  scheduleSync(800);
}

export function useSyncState() {
  const [s, set] = useState(state);
  useEffect(() => { subs.add(set); set(state); return () => { subs.delete(set); }; }, []);
  return s;
}

// ---------- Linking another device (QR or code) ----------
export async function startPairing(): Promise<{ code: string; expiresIn: number } | null> {
  const key = await syncKey(); if (!key) return null;
  const r = await post<{ ok: boolean; code?: string; expiresIn?: number }>({ type: 'pairstart', key });
  return r.ok && r.code ? { code: r.code, expiresIn: r.expiresIn ?? 600 } : null;
}
export const pairLink = (code: string) => `${location.origin}${location.pathname}#pair=${code}`;
export const cleanPairCode = (raw: string) => {
  const m = raw.match(/#pair=([A-Za-z0-9-]+)/);
  return (m ? m[1] : raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
};
