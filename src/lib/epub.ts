// EPUB import: reads metadata and cover, stores the file on the device.
import ePub from 'epubjs';
import { Book, Shelf, getBooks, newId, putCover, putFile, upsertBook } from './db';

export async function importEpub(file: File, opts: { shelf?: Shelf; catalogueId?: string; existingId?: string } = {}): Promise<Book> {
  const data = await file.arrayBuffer();
  const epub = ePub(data.slice(0));
  await epub.ready;
  const meta = await epub.loaded.metadata;

  // Same book already on this device: open it instead of adding a duplicate.
  const title0 = (meta.title || file.name.replace(/\.epub$/i, '')).trim().toLowerCase();
  const dup = (await getBooks()).find((b) => b.kind === 'epub' && b.title.trim().toLowerCase() === title0 && (b.author || '').trim().toLowerCase() === (meta.creator || 'Unknown author').trim().toLowerCase());
  if (dup) { epub.destroy(); return dup; }

  const id = opts.existingId ?? newId();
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
  };
  await upsertBook(book);
  return book;
}
