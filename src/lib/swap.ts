// BookSwap: a quarterly, city-only book exchange. Everyone in a round brings one book to their chapter's meet
// and goes home with another, in a ring drawn after the round closes. Live members only.
import { useEffect, useState } from 'preact/hooks';
import { API_URL, getMember } from './member';
import { STAGING } from './track';

export interface SwapState {
  ok: boolean;
  city: string;
  round: { id: string; closes: string; meet: string; status: string; open: boolean; count: number } | null;
  entry: { title: string; author: string; condition: string; note: string; handed: boolean; received: boolean } | null;
  match: { givesTo: string; receives: { title: string; author: string; condition: string; note: string; from: string; handed: boolean } } | null;
}
export const CONDITIONS = ['Like new', 'Good', 'Well loved'];

async function memberKey(): Promise<string | null> {
  if (STAGING) return null;
  const m = await getMember();
  return m && !m.sample && m.key ? m.key : null;
}

export async function fetchSwaps(): Promise<SwapState | null> {
  const key = await memberKey();
  if (!key) return null;
  try {
    const r = await fetch(`${API_URL}?${new URLSearchParams({ action: 'swaps', key })}`);
    const j = await r.json();
    return j.ok ? j : null;
  } catch { return null; }
}

async function post(body: Record<string, unknown>): Promise<SwapState & { reason?: string }> {
  const key = await memberKey();
  if (!key) return { ok: false } as any;
  const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, key }) });
  return r.json();
}
export const joinSwap = (d: { title: string; author: string; condition: string; note: string }) => post({ type: 'swapjoin', ...d });
export const leaveSwap = () => post({ type: 'swapleave' });
export const markSwap = (what: 'handed' | 'received') => post({ type: 'swapmark', what });

export function useSwaps(): [SwapState | null | undefined, (s: SwapState) => void, () => void] {
  const [s, set] = useState<SwapState | null | undefined>(undefined);
  const load = () => { fetchSwaps().then(set); };
  useEffect(load, []);
  return [s, set, load];
}
