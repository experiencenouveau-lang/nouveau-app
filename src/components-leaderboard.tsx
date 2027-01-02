import { useEffect, useRef, useState } from 'preact/hooks';
import { Leaderboard, fetchLeaderboard, identity, myHash, submitPick } from './lib/clubapi';
import { formatDate } from './lib/catalogue';
import { Sheet } from './components';
import { trackEvent } from './lib/track';

const MEDAL = ['1st', '2nd', '3rd'];

/** Top 3 for the book of the month. When it closes, the number 1 becomes King or Queen and picks the next book. */
export function LeaderboardCard({ book, closes }: { book: string; closes: string }) {
  const [lb, setLb] = useState<Leaderboard | null | undefined>(undefined);
  const [mine, setMine] = useState('');
  const [picking, setPicking] = useState(false);

  // Only the answer for the book on screen is kept: when the month changes while an older request is
  // still on its way (the app opens with the bundled book, then the sheet's), the late answer is dropped.
  const want = useRef('');
  async function load() {
    const key = `${book}|${closes}`;
    want.current = key;
    let next: Leaderboard | null;
    try { next = await fetchLeaderboard(book, closes); } catch { next = null; }
    if (want.current !== key) return;
    if (next && next.book && next.book !== book) return;
    setLb(next);
    const me = await identity();
    if (me && want.current === key) setMine(await myHash(me.id));
  }
  useEffect(() => { setLb(undefined); load(); const on = () => load(); window.addEventListener('nv:quiz', on); return () => window.removeEventListener('nv:quiz', on); }, [book, closes]);

  if (lb === undefined) return <div class="card"><p class="small">Loading leaderboard…</p></div>;
  if (lb === null) return <div class="card"><p class="h3">Leaderboard</p><p class="text" style={{ marginTop: 4 }}>The leaderboard appears when you're online.</p></div>;

  const winner = lb.top[0];
  const iWon = lb.final && !!winner && winner.keyHash === mine;
  const closeLabel = lb.closes ? formatDate(lb.closes.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' }) : '';

  return (
    <div class="card lb">
      <div class="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <p class="h3">{lb.final ? 'Final standings' : 'Leaderboard'}</p>
        <span class="small">{lb.final ? 'Closed' : closeLabel ? `Closes ${closeLabel}` : ''}</span>
      </div>
      {lb.top.length ? (
        <ol class="lb-list">
          {lb.top.map((r) => (
            <li class={r.keyHash === mine ? 'me' : ''}>
              <span class={`lb-rank r${r.rank}`}>{MEDAL[r.rank - 1]}</span>
              <span class="lb-name">{r.name}{r.keyHash === mine ? ' (you)' : ''}<span class="small">{r.city ? ` · ${r.city}` : ''}</span></span>
              <span class="lb-score">{r.score}<span class="small">/{r.total}</span></span>
            </li>
          ))}
        </ol>
      ) : <p class="text" style={{ marginTop: 8 }}>No scores yet. Finish a quiz to get on the board.</p>}
      <p class="small" style={{ marginTop: 12 }}>First attempts only. The number 1 when it closes becomes King or Queen of the month and chooses the next book.</p>

      {lb.final && lb.crown && (
        <div class="crown">
          <p class="eyebrow" style={{ margin: 0 }}>{lb.crown.title} of the month</p>
          <p class="h3" style={{ marginTop: 6 }}>{lb.crown.title} {lb.crown.name} has chosen next month's book</p>
          <p class="text" style={{ marginTop: 4 }}><b style={{ fontWeight: 500 }}>{lb.crown.nextTitle}</b>{lb.crown.nextAuthor ? ` by ${lb.crown.nextAuthor}` : ''}</p>
        </div>
      )}
      {lb.final && !lb.crown && winner && (
        iWon ? (
          <div class="crown">
            <p class="eyebrow" style={{ margin: 0 }}>You won the month</p>
            <p class="h3" style={{ marginTop: 6 }}>Choose the book the club reads next</p>
            <button class="btn btn-sm" style={{ marginTop: 12 }} onClick={() => setPicking(true)}>Choose next book</button>
          </div>
        ) : (
          <div class="crown"><p class="text">{winner.name} won this month and is choosing the next book.</p></div>
        )
      )}
      {picking && <PickSheet book={book} closes={closes} onClose={() => setPicking(false)} onDone={() => { setPicking(false); load(); }} />}
    </div>
  );
}

function PickSheet({ book, closes, onClose, onDone }: { book: string; closes: string; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState<'King' | 'Queen'>('Queen');
  const [next, setNext] = useState('');
  const [author, setAuthor] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save(e: Event) {
    e.preventDefault();
    if (!next.trim()) return;
    setBusy(true); setErr('');
    try {
      const r = await submitPick(book, title, next.trim(), author.trim(), closes);
      if (r?.ok) { trackEvent('book_picked', next.trim()); onDone(); }
      else setErr(r?.reason === 'already chosen' ? 'The next book has already been chosen.' : "That didn't go through. Try again in a moment.");
    } catch { setErr("That didn't go through. Check your connection."); }
    setBusy(false);
  }
  return (
    <Sheet onClose={onClose} label="Choose next book">
      <form onSubmit={save}>
        <p class="eyebrow">Your crown, your pick</p>
        <h2 class="h2">Choose next month's book</h2>
        <p class="text" style={{ marginTop: 6 }}>Your choice goes straight to the club's plan for next month.</p>
        <div class="field"><label>Your title</label>
          <div class="segmented" role="radiogroup">
            {(['Queen', 'King'] as const).map((t) => <button type="button" role="radio" aria-selected={title === t} aria-checked={title === t} onClick={() => setTitle(t)}>{t}</button>)}
          </div>
        </div>
        <div class="field"><label for="nb">Book title</label><input id="nb" class="input" required value={next} onInput={(e) => setNext((e.target as HTMLInputElement).value)} /></div>
        <div class="field"><label for="na">Author</label><input id="na" class="input" value={author} onInput={(e) => setAuthor((e.target as HTMLInputElement).value)} /></div>
        {err && <p class="text" style={{ marginTop: 10, color: '#B4441A' }}>{err}</p>}
        <div class="actions">
          <button type="button" class="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
          <button class="btn btn-sm" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Confirm my pick'}</button>
        </div>
      </form>
    </Sheet>
  );
}
