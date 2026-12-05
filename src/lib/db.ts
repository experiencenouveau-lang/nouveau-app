// Offline storage on the device (IndexedDB via idb-keyval).
import { get, set, del, createStore } from 'idb-keyval';

const store = createStore('nouveau', 'kv');

export type Shelf = 'nouveau' | 'league' | 'personal';
export type Kind = 'epub' | 'elsewhere';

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
}

export interface Settings {
  fontSize: number;          // percent
  theme: 'light' | 'sepia' | 'dark';
  name?: string;             // name set in the app; overrides the sign-up name
  onboarded?: boolean;
  readerHintSeen?: boolean;
  pageFlip?: boolean;          // page-turn effect, on unless turned off
  reminders?: { days: number[]; time: string; minutes: number; inApp: boolean };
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
  const books = await getBooks();
  const i = books.findIndex((b) => b.id === book.id);
  if (i >= 0) books[i] = book; else books.push(book);
  await saveBooks(books);
}
export async function patchBook(id: string, patch: Partial<Book>) {
  const books = await getBooks();
  const i = books.findIndex((b) => b.id === id);
  if (i < 0) return;
  books[i] = { ...books[i], ...patch };
  await saveBooks(books);
}
export async function removeBook(id: string) {
  await saveBooks((await getBooks()).filter((b) => b.id !== id));
  await Promise.all([del(`file:${id}`, store), del(`cover:${id}`, store), del(`locations:${id}`, store)]);
}

export const putFile = (id: string, data: ArrayBuffer) => set(`file:${id}`, data, store);
export const getFile = (id: string) => get<ArrayBuffer>(`file:${id}`, store);
export const putCover = (id: string, blob: Blob) => set(`cover:${id}`, blob, store);
export const getCover = (id: string) => get<Blob>(`cover:${id}`, store);
export const putLocations = (id: string, json: string) => set(`locations:${id}`, json, store);
export const getLocations = (id: string) => get<string>(`locations:${id}`, store);

export async function getSettings(): Promise<Settings> {
  return { ...defaultSettings, ...((await get<Settings>('settings', store)) ?? {}) };
}
export async function saveSettings(s: Settings) {
  await set('settings', s, store);
  window.dispatchEvent(new Event('nv:settings'));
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
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
