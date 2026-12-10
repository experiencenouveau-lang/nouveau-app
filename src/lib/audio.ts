// Audiobooks: one or several audio files per book. Files stay on the device; position and speed sync with the account.
import { Book, fingerprint, getBooks, localFileIds, newId, patchBook, putCover, putFile, putPart, upsertBook } from './db';

export const AUDIO_ACCEPT = 'audio/*,.m4b,.m4a,.mp3,.aac,.ogg,.opus,.wav';
export const isAudioFile = (f: File) => /^audio\//.test(f.type) || /\.(m4b|m4a|mp3|aac|ogg|opus|wav)$/i.test(f.name);

/** Natural order, so "Part 2" comes before "Part 10". */
export const sortParts = (files: File[]) => [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

/** Reads the length of an audio file (seconds); 0 if the browser can't tell. */
export function audioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob), a = new Audio();
    let settled = false;
    const done = (d: number) => { if (settled) return; settled = true; URL.revokeObjectURL(url); a.removeAttribute('src'); resolve(isFinite(d) && d > 0 ? d : 0); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
    setTimeout(() => done(a.duration || 0), 10000);
    a.src = url;
  });
}

// ---- MP4/M4B metadata: chapter marks (Nero "chpl"), title, author and cover ----
async function readBox(blob: Blob, at: number) {
  const h = new DataView(await blob.slice(at, at + 16).arrayBuffer());
  if (h.byteLength < 8) return null;
  let size = h.getUint32(0); const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
  let header = 8;
  if (size === 1 && h.byteLength >= 16) { size = Number(h.getBigUint64(8)); header = 16; }
  if (size === 0) size = blob.size - at;
  return size >= header ? { type, size, header } : null;
}
function children(view: DataView, start: number, end: number) {
  const out: { type: string; start: number; size: number }[] = [];
  let at = start;
  while (at + 8 <= end) {
    const size = view.getUint32(at), type = String.fromCharCode(view.getUint8(at + 4), view.getUint8(at + 5), view.getUint8(at + 6), view.getUint8(at + 7));
    if (size < 8 || at + size > end) break;
    out.push({ type, start: at, size }); at += size;
  }
  return out;
}
const dec = new TextDecoder();
export interface Mp4Meta { chapters: { title: string; start: number }[]; title?: string; author?: string; cover?: Blob }
export async function readMp4Meta(file: Blob): Promise<Mp4Meta> {
  const meta: Mp4Meta = { chapters: [] };
  let at = 0, moov: { start: number; size: number } | null = null;
  for (let i = 0; i < 50 && at < file.size; i++) {
    const b = await readBox(file, at); if (!b) break;
    if (b.type === 'moov') { moov = { start: at, size: b.size }; break; }
    at += b.size;
  }
  if (!moov || moov.size > 64 * 1024 * 1024) return meta;
  const view = new DataView(await file.slice(moov.start, moov.start + moov.size).arrayBuffer());
  const find = (start: number, end: number, path: string[]): { start: number; size: number } | null => {
    for (const c of children(view, start, end)) if (c.type === path[0]) return path.length === 1 ? c : find(c.start + 8 + (c.type === 'meta' ? 4 : 0), c.start + c.size, path.slice(1));
    return null;
  };
  const chpl = find(8, view.byteLength, ['udta', 'chpl']);
  if (chpl) {
    let p = chpl.start + 8; const version = view.getUint8(p); p += 4; if (version) p += 4;
    const n = view.getUint8(p); p += 1;
    for (let i = 0; i < n && p + 9 <= chpl.start + chpl.size; i++) {
      const start = Number(view.getBigUint64(p)) / 1e7; p += 8;
      const len = view.getUint8(p); p += 1;
      meta.chapters.push({ start, title: dec.decode(new Uint8Array(view.buffer, view.byteOffset + p, len)).trim() || `Chapter ${i + 1}` }); p += len;
    }
  }
  const ilst = find(8, view.byteLength, ['udta', 'meta', 'ilst']);
  if (ilst) {
    for (const item of children(view, ilst.start + 8, ilst.start + ilst.size)) {
      const data = children(view, item.start + 8, item.start + item.size).find((c) => c.type === 'data');
      if (!data) continue;
      const body = new Uint8Array(view.buffer, view.byteOffset + data.start + 16, data.size - 16);
      if (item.type === '©nam') meta.title = dec.decode(body).trim();
      else if (item.type === '©ART' || item.type === 'aART') meta.author = meta.author || dec.decode(body).trim();
      else if (item.type === 'covr') meta.cover = new Blob([body.slice()], { type: view.getUint32(data.start + 8) === 14 ? 'image/png' : 'image/jpeg' });
    }
  }
  return meta;
}
const isMp4 = (f: File) => /\.(m4b|m4a|mp4|aac)$/i.test(f.name) || /mp4|m4a|x-m4b/.test(f.type);

const titleFromName = (name: string) => name.replace(/\.(m4b|m4a|mp3|aac|ogg|opus|wav)$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
const commonTitle = (files: File[]) => {
  if (files.length === 1) return titleFromName(files[0].name);
  const names = files.map((f) => titleFromName(f.name));
  let p = names[0];
  for (const n of names) while (!n.startsWith(p)) p = p.slice(0, -1);
  return p.replace(/[\s\-–_.(]*(part|chapter|track|cd|disc)?\s*\d*\s*$/i, '').trim() || names[0];
};
/** Fingerprint of the whole book: the first file's fingerprint plus how many files. */
const bookPrint = async (files: File[]) => `${await fingerprint(files[0])}${files.length > 1 ? `x${files.length}` : ''}`;

async function storeParts(id: string, files: File[]) {
  for (let i = 1; i < files.length; i++) await putPart(id, i, files[i]);
  await putFile(id, files[0]);        // last, so the book only counts as "on this device" once every part is saved
}

/** Adds an audiobook from one or more files (or attaches them to one already in the library from another device). */
export async function addAudiobook(input: File[] | File, opts: { title?: string; author?: string; catalogueId?: string; shelf?: Book['shelf'] } = {}): Promise<Book> {
  const files = sortParts(Array.isArray(input) ? input : [input]);
  if (!files.length || !files.every(isAudioFile)) throw new Error('not-audio');
  const hash = await bookPrint(files);
  const books = await getBooks(), local = await localFileIds();
  const waiting = books.find((b) => b.kind === 'audio' && b.fileHash === hash && !local.has(b.id));
  if (waiting) return attachAudio(files, waiting.id);
  const dup = books.find((b) => b.kind === 'audio' && b.fileHash === hash);
  if (dup) return dup;
  const meta = files.length === 1 && isMp4(files[0]) ? await readMp4Meta(files[0]).catch(() => ({ chapters: [] } as Mp4Meta)) : { chapters: [] } as Mp4Meta;
  const parts = [];
  for (const f of files) parts.push({ name: f.name, size: f.size, duration: await audioDuration(f) });
  const id = newId();
  await storeParts(id, files);
  let hasCover = false;
  if (meta.cover) { await putCover(id, meta.cover); hasCover = true; }
  const book: Book = {
    id, kind: 'audio', shelf: opts.shelf ?? 'personal', catalogueId: opts.catalogueId,
    title: opts.title || meta.title || commonTitle(files) || 'Audiobook', author: opts.author || meta.author || 'Unknown author',
    progress: 0, addedAt: Date.now(), fileHash: hash, fileSize: files.reduce((n, f) => n + f.size, 0), fileName: files.length > 1 ? `${files.length} audio files` : files[0].name,
    parts, chapters: meta.chapters.length > 1 ? meta.chapters : undefined, duration: parts.reduce((n, p) => n + p.duration, 0), audioPos: 0, speed: 1, hasCover,
  };
  await upsertBook(book);
  return book;
}

/** Puts the audio files on this device for an audiobook that is already in the library. */
export async function attachAudio(input: File[] | File, id: string): Promise<Book> {
  const files = sortParts(Array.isArray(input) ? input : [input]);
  if (!files.length || !files.every(isAudioFile)) throw new Error('not-audio');
  const book = (await getBooks()).find((b) => b.id === id)!;
  const expected = book.parts?.length ?? 1;
  if (files.length !== expected) throw new Error(`parts:${expected}`);
  await storeParts(id, files);
  const parts = book.parts?.length === files.length ? book.parts : await Promise.all(files.map(async (f) => ({ name: f.name, size: f.size, duration: await audioDuration(f) })));
  await patchBook(id, { kind: 'audio', fileHash: book.fileHash || await bookPrint(files), parts, duration: book.duration || parts.reduce((n, p) => n + p.duration, 0) });
  return (await getBooks()).find((b) => b.id === id)!;
}

export const fmtTime = (s: number) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};
