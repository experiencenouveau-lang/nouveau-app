// BookSwap pool (Reviews 5 and 5A): members list printed books any time; Nouveau announces a swap per city,
// members wish for up to 3 books, then a draw matches everyone. Photos are shrunk and re-encoded here, which
// drops location and other hidden data, before they leave the phone.
import { API_URL, getMember } from './member';
import { STAGING } from './track';

export interface PoolBook { id: string; title: string; author: string; condition: string; cover: string; giver: string; note: string; days: number; mine: boolean }
export interface MyListing { id: string; title: string; author: string; condition: string; note: string; cover: string; status: string; hasPhoto: boolean; reason: string; editable: boolean }
export interface PoolState {
  ok: boolean; mode: 'pool'; city: string; count: number; soon: boolean; host: string; hasNumber: boolean;
  mine: MyListing[]; shelf: PoolBook[]; wishes: string[];
  round: { id: string; closes: string; meet: string; status: string; open: boolean; host: string } | null;
  match: { giving: { title: string; author: string } | null; receiving: { title: string; author: string; condition: string; note: string; cover: string; from: string; photo: string } | null; meet: string } | null;
  reason?: string;
}

async function key(): Promise<string | null> {
  if (STAGING) return null;
  const m = await getMember();
  return m && !m.sample && m.key ? m.key : null;
}
async function post(body: Record<string, unknown>): Promise<PoolState> {
  const k = await key();
  if (!k) return { ok: false } as PoolState;
  const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, key: k }) });
  return r.json();
}
export const listBook = (d: { id?: string; title: string; author: string; condition: string; note: string; cover: string; photo?: string; photo2?: string; number?: string; keep?: boolean }) => post({ type: 'swaplist', ...d });
export const withdrawBook = (id: string) => post({ type: 'swapwithdraw', id });
export const saveWishes = (ids: string[]) => post({ type: 'swapwish', ids });
export const reportProblem = (text: string) => post({ type: 'swapreport', text });

export const coverUrl = (id: string, size: 'S' | 'M' = 'M') => (/^\d+$/.test(id) ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : '');

export interface Edition { title: string; author: string; cover: string }
/** Editions with covers from Open Library (by title; covers fetched by cover id, not ISBN). */
export async function findEditions(title: string): Promise<Edition[]> {
  const q = title.trim();
  if (q.length < 3) return [];
  try {
    const r = await fetch(`https://openlibrary.org/search.json?${new URLSearchParams({ title: q, limit: '8', fields: 'title,author_name,cover_i' })}`);
    const j = await r.json();
    return (j.docs || []).filter((d: any) => d.cover_i).slice(0, 6).map((d: any) => ({ title: String(d.title || ''), author: String((d.author_name || [])[0] || ''), cover: String(d.cover_i) }));
  } catch { return []; }
}

/** About 1,200 px on the long side, re-encoded as JPEG: no location or other metadata survives. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|heic|heif|webp)$/i.test(file.type) && !/\.(jpe?g|png|heic|heif|webp)$/i.test(file.name)) throw new Error('type');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}
