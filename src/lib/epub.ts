// EPUB import: reads metadata and cover, stores the file on the device.
import ePub from 'epubjs';
import { Book, Shelf, fingerprint, getBooks, localFileIds, newId, patchBook, putCover, putFile, upsertBook } from './db';

export async function importEpub(file: File, opts: { shelf?: Shelf; catalogueId?: string; existingId?: string } = {}): Promise<Book> {
  const data = await file.arrayBuffer();
  const epub = ePub(data.slice(0));
  await epub.ready;
  const meta = await epub.loaded.metadata;

  const hash = await fingerprint(file);
  const books = await getBooks(), local = await localFileIds();
  const title0 = (meta.title || file.name.replace(/\.epub$/i, '')).trim().toLowerCase();
  const author0 = (meta.creator || 'Unknown author').trim().toLowerCase();
  const sameBook = (b: Book) => b.kind === 'epub' && (b.fileHash === hash || (b.title.trim().toLowerCase() === title0 && (b.author || '').trim().toLowerCase() === author0));

  // The book is in the library (added on another device, or the file was removed here): attach this file to it.
  const waiting = opts.existingId ? books.find((b) => b.id === opts.existingId) : books.find((b) => sameBook(b) && !local.has(b.id));
  if (waiting) {
    let hasCover = waiting.hasCover ?? false;
    try { const cu = await epub.coverUrl(); if (cu) { await putCover(waiting.id, await (await fetch(cu)).blob()); hasCover = true; } } catch { /* no cover */ }
    epub.destroy();
    await putFile(waiting.id, data);
    await patchBook(waiting.id, { fileHash: hash, fileSize: file.size, fileName: file.name, hasCover, kind: 'epub' });
    return (await getBooks()).find((b) => b.id === waiting.id)!;
  }
  // Same book already on this device: open it instead of adding a duplicate.
  const dup = books.find((b) => sameBook(b) && local.has(b.id));
  if (dup) { epub.destroy(); return dup; }

  const id = newId();
  let hasCover = false;
  try {
    const coverUrl = await epub.coverUrl();
    if (coverUrl) {
      const blob = await (await fetch(coverUrl)).blob();
      await putCover(id, blob);
      hasCover = true;
    }
  } catch { /* no cover in this file */ }
  epub.destroy();

  await putFile(id, data);
  const book: Book = {
    id,
    title: (meta.title || file.name.replace(/\.epub$/i, '')).trim(),
    author: (meta.creator || 'Unknown author').trim(),
    shelf: opts.shelf ?? 'personal',
    kind: 'epub',
    catalogueId: opts.catalogueId,
    hasCover,
    progress: 0,
    addedAt: Date.now(),
    fileHash: hash,
    fileSize: file.size,
    fileName: file.name,
  };
  await upsertBook(book);
  return book;
}
