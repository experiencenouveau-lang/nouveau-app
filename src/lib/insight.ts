// "About this book": synopsis, first published, pages and subjects. Nouveau's own text (sheet) wins;
// otherwise the first reader's app looks the book up on Open Library and shares it through the sign-up script.
import { API_URL, getMember } from './member';
import { bookKey } from './reviews';

export interface Insight { synopsis: string; year: string; pages: number; subjects: string[]; source: string; edited?: boolean }

const OL = 'https://openlibrary.org';
const norm = (s: string) => (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/^(the|a|an) /, '').replace(/[^a-z0-9]+/g, ' ').trim();
const GENERIC = /^(fiction|literature|novel|novels|large type books|accessible book|protected daisy|in library|lending library|open library|nyt|reading level|english language|general|fiction, general)/i;

function cleanSubjects(list: string[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    let s = raw.replace(/\s*\(.*?\)\s*/g, ' ').split(/\s*[,/]\s*|\s+--\s+/)[0].trim();
    if (!s || s.length > 28 || GENERIC.test(s) || /^fiction\b/i.test(s) || /:/.test(s)) continue;
    s = s.charAt(0).toUpperCase() + s.slice(1);
    if (!out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
    if (out.length === 4) break;
  }
  return out;
}

function cleanSynopsis(s: string) {
  return s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')          // markdown links
    .replace(/\(\[source\]\[\d+\]\)|\[\d+\]:\s*\S+/gi, '')
    .replace(/-{2,}\s*$/g, '').replace(/^["“](.*)["”]\s*--.*$/s, '$1')
    .replace(/\s*-{2,}\s*[^.]*$/, '')
    .replace(/\s+/g, ' ').trim();
}

async function fromOpenLibrary(title: string, author: string): Promise<Omit<Insight, 'source'> | null> {
  const q = new URLSearchParams({ title, limit: '6', fields: 'key,title,author_name,first_publish_year,number_of_pages_median,subject' });
  if (author && !/^unknown/i.test(author)) q.set('author', author);
  const res = await fetch(`${OL}/search.json?${q}`);
  if (!res.ok) return null;
  const docs: any[] = (await res.json()).docs ?? [];
  const t = norm(title);
  const matches = docs.filter((d) => norm(d.title) === t || norm(d.title).startsWith(t) || t.startsWith(norm(d.title)));
  if (!matches.length) return null;
  let synopsis = '';
  for (const d of matches.slice(0, 3)) {
    try {
      if (!/^\/works\//.test(String(d.key || ""))) continue;
      const w = await (await fetch(`${OL}${d.key}.json`)).json();
      const desc = typeof w.description === 'string' ? w.description : w.description?.value ?? '';
      if (desc.trim().length > 40) { synopsis = cleanSynopsis(desc); break; }
    } catch { /* try the next edition */ }
  }
  const years = matches.map((d) => d.first_publish_year).filter(Boolean);
  const pages = matches.map((d) => d.number_of_pages_median).filter((n) => n > 40).sort((a, b) => a - b);
  return {
    synopsis: synopsis.slice(0, 1500),
    year: years.length ? String(Math.min(...years)) : '',
    pages: pages.length ? pages[Math.floor(pages.length / 2)] : 0,
    subjects: cleanSubjects(matches.flatMap((d) => d.subject ?? [])),
  };
}

const cacheKey = (k: string) => `nv_ins_${k}`;
/** Only linked members' apps fill the shared summary cache (the script rejects others). */
async function memberKey() { const m = await getMember(); return m && !m.sample ? m.key : ''; }
function cached(k: string): Insight | null | undefined {
  try {
    const raw = localStorage.getItem(cacheKey(k)); if (!raw) return undefined;
    const { at, v } = JSON.parse(raw);
    return Date.now() - at < 3 * 864e5 ? v : undefined;
  } catch { return undefined; }
}
function remember(k: string, v: Insight | null) { try { localStorage.setItem(cacheKey(k), JSON.stringify({ at: Date.now(), v })); } catch { /* storage full or blocked */ } }

export async function getInsight(title: string, author: string): Promise<Insight | null> {
  const k = bookKey(title, author);
  if (!k) return null;
  const c = cached(k);
  if (c !== undefined) return c;
  let shared: { ok: boolean; insight: Insight | null; stale: boolean; hidden?: boolean } | null = null;
  try { shared = await (await fetch(`${API_URL}?${new URLSearchParams({ action: 'insight', book: k })}`)).json(); } catch { /* offline: try Open Library */ }
  if (shared?.ok && (shared.hidden || (shared.insight && !shared.stale))) { remember(k, shared.insight); return shared.insight; }
  let found: Omit<Insight, 'source'> | null = null;
  try { found = await fromOpenLibrary(title, author); } catch { /* not found or offline */ }
  if (!found || (!found.synopsis && !found.pages && !found.subjects.length)) { const v = shared?.insight ?? null; remember(k, v); return v; }
  const mine: Insight = { ...found, source: 'Open Library' };
  try {
    const saved = await (await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ type: 'insight', title, author, ...found, key: await memberKey() }) })).json();
    if (saved?.ok) { remember(k, saved.insight); return saved.insight; }
  } catch { /* keep the local result */ }
  remember(k, mine);
  return mine;
}

/** About how long the book takes at an average pace (about 1.6 minutes a page). */
export function readingTime(pages: number) {
  if (!pages) return '';
  const h = (pages * 1.6) / 60;
  return h < 1 ? 'Under an hour to read' : `About ${Math.round(h)} h to read`;
}
