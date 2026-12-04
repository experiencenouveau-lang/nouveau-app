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

import { Member, getMember } from './member';
import { Settings, getSettings } from './db';

export function useMember() {
  const [m, setM] = useState<Member | null | undefined>(undefined);
  useEffect(() => {
    const load = () => getMember().then((x) => setM(x ?? null));
    load();
    window.addEventListener('nv:member', load);
    return () => window.removeEventListener('nv:member', load);
  }, []);
  return m;   // undefined while loading
}

export function useSettings() {
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => {
    const load = () => getSettings().then(setS);
    load();
    window.addEventListener('nv:settings', load);
    return () => window.removeEventListener('nv:settings', load);
  }, []);
  return s;
}

/** Name shown in the app: the app-set name wins, then the sign-up first name. */
export function useDisplayName() {
  const s = useSettings(), m = useMember();
  return (s?.name?.trim() || m?.firstName || '').trim();
}
