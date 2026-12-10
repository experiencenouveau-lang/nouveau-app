// Audiobooks: files stay on the device; position and speed sync with the account.
import { Book, fingerprint, getBooks, localFileIds, newId, patchBook, putFile, upsertBook } from './db';

export const AUDIO_ACCEPT = 'audio/*,.m4b,.m4a,.mp3,.aac,.ogg,.opus,.wav';
export const isAudioFile = (f: File) => /^audio\//.test(f.type) || /\.(m4b|m4a|mp3|aac|ogg|opus|wav)$/i.test(f.name);

/** Reads the length of an audio file (seconds); 0 if the browser can't tell. */
export function audioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob), a = new Audio();
    const done = (d: number) => { URL.revokeObjectURL(url); resolve(isFinite(d) ? d : 0); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
    setTimeout(() => done(a.duration || 0), 8000);
    a.src = url;
  });
}

const titleFromName = (name: string) => name.replace(/\.(m4b|m4a|mp3|aac|ogg|opus|wav)$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Adds an audiobook (or attaches the file to an audiobook already in the library from another device). */
export async function addAudiobook(file: File, meta: { title?: string; author?: string } = {}): Promise<Book> {
  if (!isAudioFile(file)) throw new Error('not-audio');
  const hash = await fingerprint(file);
  const books = await getBooks(), local = await localFileIds();
  const waiting = books.find((b) => b.kind === 'audio' && b.fileHash === hash && !local.has(b.id));
  if (waiting) return attachAudio(file, waiting.id);
  const dup = books.find((b) => b.kind === 'audio' && b.fileHash === hash);
  if (dup) return dup;
  const id = newId();
  await putFile(id, file);
  const book: Book = {
    id, kind: 'audio', shelf: 'personal', title: (meta.title || titleFromName(file.name)) || 'Audiobook', author: meta.author || 'Unknown author',
    progress: 0, addedAt: Date.now(), fileHash: hash, fileSize: file.size, fileName: file.name, duration: await audioDuration(file), audioPos: 0, speed: 1,
  };
  await upsertBook(book);
  return book;
}

/** Puts an audio file on this device for a book that is already in the library. */
export async function attachAudio(file: File, id: string): Promise<Book> {
  if (!isAudioFile(file)) throw new Error('not-audio');
  await putFile(id, file);
  const book = (await getBooks()).find((b) => b.id === id)!;
  await patchBook(id, { kind: 'audio', fileHash: await fingerprint(file), fileSize: file.size, fileName: file.name, duration: book.duration || await audioDuration(file) });
  return (await getBooks()).find((b) => b.id === id)!;
}
