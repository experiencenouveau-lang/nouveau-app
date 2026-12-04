import { useEffect, useState } from 'preact/hooks';
import { Book, getBooks, getCover, getLog, ReadingLog } from './db';

export function useBooks() {
  const [books, setBooks] = useState<Book[] | null>(null);
  useEffect(() => {
    const load = () => getBooks().then(setBooks);
    load();
    window.addEventListener('nv:books', load);
    return () => window.removeEventListener('nv:books', load);
  }, []);
  return books;
}

export function useLog() {
  const [log, setLog] = useState<ReadingLog>({});
  useEffect(() => { getLog().then(setLog); }, []);
  return log;
}

// Object URL for a stored cover blob, or the catalogue asset path.
export function useCover(book?: Book) {
  const [url, setUrl] = useState<string | undefined>(book?.coverUrl);
  useEffect(() => {
    if (!book) return;
    if (book.coverUrl) { setUrl(book.coverUrl); return; }
    if (!book.hasCover) { setUrl(undefined); return; }
    let u: string | undefined;
    getCover(book.id).then((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [book?.id, book?.hasCover, book?.coverUrl]);
  return url;
}
