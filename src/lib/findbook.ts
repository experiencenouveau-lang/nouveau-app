/** Find a book (council Review 9, item 4): search Open Library by title or author and fill in the details.
 *  Only the words typed are sent to Open Library; nothing about the member. Typing by hand stays for offline use. */
export interface FoundBook { title: string; author: string; pages?: number; cover?: string; year?: number }

export async function searchBooks(q: string, signal?: AbortSignal): Promise<FoundBook[]> {
  q = q.trim();
  if (q.length < 3) return [];
  const url = `https://openlibrary.org/search.json?${new URLSearchParams({ q, limit: '12', fields: 'title,author_name,cover_i,number_of_pages_median,first_publish_year' })}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('search');
  const j = await r.json();
  const seen = new Set<string>(), out: FoundBook[] = [];
  for (const d of j.docs || []) {
    const title = String(d.title || '').slice(0, 200), author = String((d.author_name || [])[0] || '').slice(0, 120);
    if (!title) continue;
    const key = (title + '|' + author).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, author, pages: Number(d.number_of_pages_median) || undefined, cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${Number(d.cover_i)}-M.jpg` : undefined, year: Number(d.first_publish_year) || undefined });
    if (out.length >= 6) break;
  }
  return out;
}

/** CSV of the member's reading record (council Review 9, item 6). Made on the device; nothing is sent. */
export function readingRecordCsv(books: { title: string; author: string; totalPages?: number; progress: number; addedAt: number; finishedAt?: number; pastFinishes?: number[]; kind: string; shelf?: string }[], log: Record<string, number>): string {
  const q = (v: unknown) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
  const day = (t?: number) => (t ? new Date(t).toISOString().slice(0, 10) : '');
  const how = (k: string) => (k === 'epub' ? 'In the app' : k === 'audio' ? 'Audiobook' : 'Elsewhere');
  const rows = [['Title', 'Author', 'Pages', 'Progress', 'How', 'Added', 'Finished', 'Earlier finishes']];
  for (const b of [...books].sort((a, z) => a.addedAt - z.addedAt))
    rows.push([b.title, b.author, b.totalPages ? String(b.totalPages) : '', `${Math.round(Math.min(1, Math.max(0, b.progress)) * 100)}%`, how(b.kind), day(b.addedAt), day(b.finishedAt), (b.pastFinishes ?? []).map(day).join(' ')]);
  const months: Record<string, number> = {};
  for (const [k, m] of Object.entries(log)) { const mo = k.slice(0, 7); months[mo] = (months[mo] ?? 0) + (Number(m) || 0); }
  const mrows = [['Month', 'Minutes read'], ...Object.keys(months).sort().map((mo) => [mo, String(Math.round(months[mo]))])];
  return [...rows, [], ...mrows].map((r) => r.map(q).join(',')).join('\r\n');
}
