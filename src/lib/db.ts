// Offline storage on the device (IndexedDB via idb-keyval).
import { get, set, del, keys, createStore } from 'idb-keyval';

const store = createStore('nouveau', 'kv');

export type Shelf = 'nouveau' | 'league' | 'personal';
export type Kind = 'epub' | 'elsewhere' | 'audio';

export interface Book {
  id: string;
  title: string;
  author: string;
  shelf: Shelf;
  kind: Kind;
  catalogueId?: string;      // link to a Nouveau or League catalogue entry
  coverUrl?: string;         // static asset path for catalogue books
  hasCover?: boolean;        // cover blob stored under cover:<id>
  progress: number;          // 0..1
  cfi?: string;              // EPUB position
  chapter?: string;
  currentPage?: number;      // reading-elsewhere mode
  totalPages?: number;
  addedAt: number;
  lastReadAt?: number;
  finishedAt?: number;
  pastFinishes?: number[];   // finish dates of earlier reads, kept when the member reads the book again
  u?: number;                // last change (ms), for sync between devices
  fileHash?: string;         // fingerprint of the book or audio file, to recognise it on another device
  fileSize?: number;
  fileName?: string;
  audioPos?: number;         // audiobook position (seconds)
  duration?: number;         // audiobook length (seconds)
  speed?: number;            // audiobook playback speed
  parts?: { name: string; size: number; duration: number }[];   // audiobook files, in order (one or many)
  chapters?: { title: string; start: number }[];                // chapter marks from an M4B, seconds from the start
}

export interface Settings {
  fontSize: number;          // percent
  theme: 'light' | 'sepia' | 'dark';
  name?: string;             // name set in the app; overrides the sign-up name
  onboarded?: boolean;
  readerHintSeen?: boolean;
  pageFlip?: boolean;          // page-turn effect, on unless turned off
  reminders?: { days: number[]; time: string; minutes: number; inApp: boolean };
  ttsVoice?: string;
  newsletterReading?: boolean; // reading note in the monthly newsletter (on unless turned off; synced so the script can read it)
  followNouveau?: boolean;
  shareReading?: boolean;      // Read your own clubs: show my current book to my club (default on)     // in a League club: also show Nouveau's book, sessions and events (linked Nouveau members)
  shareStats?: boolean;         // opt-in anonymous reading stats (off by default)           // read-aloud voice on this device (voices differ by device, so not synced)
}

export const defaultSettings: Settings = { fontSize: 100, theme: 'light' };

export async function getBooks(): Promise<Book[]> {
  return (await get<Book[]>('books', store)) ?? [];
}
export async function saveBooks(books: Book[]) {
  await set('books', books, store);
  window.dispatchEvent(new Event('nv:books'));
}
export async function getBook(id: string) {
  return (await getBooks()).find((b) => b.id === id);
}
export async function upsertBook(book: Book) {
  book = { ...book, u: Date.now() };
  const books = await getBooks();
  const i = books.findIndex((b) => b.id === book.id);
  if (i >= 0) books[i] = book; else books.push(book);
  await saveBooks(books);
}
export async function patchBook(id: string, patch: Partial<Book>) {
  const books = await getBooks();
  const i = books.findIndex((b) => b.id === id);
  if (i < 0) return;
  books[i] = { ...books[i], ...patch, u: Date.now() };
  await saveBooks(books);
}
export async function removeBook(id: string) {
  const tomb = await getTomb(); tomb[id] = Date.now(); await set('tomb', tomb, store);
  await saveBooks((await getBooks()).filter((b) => b.id !== id));
  await dropLocalFile(id);
}

/** Deleted books (id -> time), so a deletion reaches the other devices. */
export const getTomb = async () => (await get<Record<string, number>>('tomb', store)) ?? {};
export const setTomb = (t: Record<string, number>) => set('tomb', t, store);

// Which book and audio files are on this device (the files themselves never leave it).
export const localFileIds = async () => new Set((await get<string[]>('localFiles', store)) ?? []);
export async function hasLocalFile(id: string) { return (await localFileIds()).has(id); }
export async function putFile(id: string, data: ArrayBuffer | Blob) {
  await set(`file:${id}`, data, store);
  const ids = await localFileIds(); ids.add(id); await set('localFiles', [...ids], store);
  window.dispatchEvent(new Event('nv:files'));
}
/** Extra audio parts (part 0 is stored by putFile under the book id). */
export const putPart = (id: string, i: number, blob: Blob) => set(`file:${id}#${i}`, blob, store);
export const getPart = (id: string, i: number) => get<Blob>(i === 0 ? `file:${id}` : `file:${id}#${i}`, store);
export async function dropLocalFile(id: string) {
  const extra = (await keys(store)).map(String).filter((k) => k.startsWith(`file:${id}#`));
  await Promise.all([del(`file:${id}`, store), del(`cover:${id}`, store), del(`locations:${id}`, store), ...extra.map((k) => del(k, store))]);
  const ids = await localFileIds(); ids.delete(id); await set('localFiles', [...ids], store);
}

/** One-time: record files saved before the app kept a list of them. */
export async function migrateLocalFiles() {
  if ((await get('localFiles', store)) !== undefined) return;
  const ids = (await keys(store)).map(String).filter((k) => k.startsWith('file:') && !k.includes('#')).map((k) => k.slice(5));
  await set('localFiles', ids, store);
}

/** Fingerprint of a file: SHA-256 of its first 4 MB plus its size. Quick even for large audiobooks. */
export async function fingerprint(file: Blob): Promise<string> {
  const head = await file.slice(0, 4 * 1024 * 1024).arrayBuffer();
  const sizeBytes = new TextEncoder().encode(':' + file.size);
  const buf = new Uint8Array(head.byteLength + sizeBytes.length); buf.set(new Uint8Array(head)); buf.set(sizeBytes, head.byteLength);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(h.slice(0, 12), (x) => x.toString(16).padStart(2, '0')).join('');
}

export const getFileBlob = (id: string) => get<Blob | ArrayBuffer>(`file:${id}`, store);
export async function getFile(id: string): Promise<ArrayBuffer | undefined> {
  const f = await get<Blob | ArrayBuffer>(`file:${id}`, store);
  return f instanceof Blob ? f.arrayBuffer() : f;
}
export const putCover = (id: string, blob: Blob) => set(`cover:${id}`, blob, store);
export const getCover = (id: string) => get<Blob>(`cover:${id}`, store);
export const putLocations = (id: string, json: string) => set(`locations:${id}`, json, store);
export const getLocations = (id: string) => get<string>(`locations:${id}`, store);

export async function getSettings(): Promise<Settings> {
  return { ...defaultSettings, ...((await get<Settings>('settings', store)) ?? {}) };
}
/** Settings that follow the member to other devices (the rest stay with this device). */
export const SYNCED_SETTINGS = ['name', 'reminders', 'fontSize', 'theme', 'pageFlip', 'newsletterReading', 'followNouveau', 'shareReading'] as const;
export async function saveSettings(s: Settings) {
  const prev = await getSettings();
  if (SYNCED_SETTINGS.some((k) => JSON.stringify(prev[k]) !== JSON.stringify(s[k]))) await set('settingsU', Date.now(), store);
  await set('settings', s, store);
  window.dispatchEvent(new Event('nv:settings'));
}
export const getSettingsU = async () => (await get<number>('settingsU', store)) ?? 0;
/** Used by sync: store settings that came from another device without marking them as a new change. */
export async function applySyncedSettings(s: Settings, u: number) {
  await set('settings', s, store); await set('settingsU', u, store);
  window.dispatchEvent(new Event('nv:settings'));
}

// Passport photo: a small square JPEG (data URL). '' means removed.
export interface Photo { data: string; u: number }
export const getPhoto = async () => (await get<Photo>('photo', store)) ?? { data: '', u: 0 };
export async function savePhoto(data: string, u = Date.now()) {
  await set('photo', { data, u }, store);
  window.dispatchEvent(new Event('nv:photo'));
}

// Reading time: minutes per day, keyed YYYY-MM-DD (device local time).
export type ReadingLog = Record<string, number>;
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function getLog(): Promise<ReadingLog> {
  return (await get<ReadingLog>('log', store)) ?? {};
}
export async function addReadingSeconds(seconds: number) {
  const log = await getLog();
  const k = dayKey();
  log[k] = Math.round(((log[k] ?? 0) + seconds / 60) * 100) / 100;
  await set('log', log, store);
  window.dispatchEvent(new Event('nv:log'));
}
export const setLog = (l: ReadingLog) => set('log', l, store);

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
