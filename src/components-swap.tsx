import { useState } from 'preact/hooks';
import { AddBookSheet, Sheet } from './components';
import { formatDate } from './lib/catalogue';
import { CONDITIONS, joinSwap, leaveSwap, markSwap, useSwaps, type SwapState } from './lib/swap';
import { trackEvent } from './lib/track';
import { PoolCard } from './components-swappool';
import type { PoolState } from './lib/swappool';

/** Club tab card: join this quarter's BookSwap in your city, then see who you bring a book for and what comes to you. */
export function SwapCard() {
  const [s, set] = useSwaps();
  const [joining, setJoining] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  if (s && (s as any).mode === 'pool') return <PoolCard s={s as unknown as PoolState} set={(n) => set(n as any)} />;
  if (!s || !s.round) return null;
  const r = s.round, drawn = /^drawn$/i.test(r.status), tooFew = /^too few$/i.test(r.status);
  const meet = r.meet ? formatDate(r.meet) : 'the next meet';
  const act = async (fn: () => Promise<SwapState>) => { setBusy(true); try { const n = await fn(); if (n.ok) set(n); } finally { setBusy(false); } };

  return (
    <section class="section">
      <p class="eyebrow">BookSwap · {s.city}</p>
      <div class="card swap-card">
        {tooFew && <>
          <p class="h3">Not enough books this round</p>
          <p class="text" style={{ marginTop: 4 }}>A swap needs at least three readers. The next round opens next quarter.</p>
        </>}

        {!drawn && !tooFew && !s.entry && <>
          <p class="h3">Bring a book, take a book</p>
          <p class="text" style={{ marginTop: 4 }}>Join with a book you're happy to pass on. After {formatDate(r.closes)} we draw the swap, and you'll see who you're bringing it for and which book is coming to you, at the meet on {meet}.</p>
          <p class="small" style={{ marginTop: 8 }}>{r.count ? `${r.count} ${r.count === 1 ? 'reader has' : 'readers have'} joined` : 'Be the first to join'}</p>
          {r.open && <div class="actions" style={{ justifyContent: 'flex-start' }}><button class="btn btn-sm" onClick={() => setJoining(true)}>Join the swap</button></div>}
        </>}

        {!drawn && !tooFew && s.entry && <>
          <span class="tag">You're in</span>
          <p class="h3" style={{ marginTop: 10 }}>You're bringing {s.entry.title}</p>
          <p class="small" style={{ marginTop: 2 }}>{[s.entry.author, s.entry.condition].filter(Boolean).join(' · ')}</p>
          <p class="text" style={{ marginTop: 8 }}>{r.open ? `The draw happens after ${formatDate(r.closes)}.` : 'Drawing the swap now. Check back soon.'} {r.count} {r.count === 1 ? 'reader' : 'readers'} so far.</p>
          {r.open && <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn btn-ghost btn-sm" onClick={() => setJoining(true)}>Change book</button>
            <button class="link" disabled={busy} onClick={() => act(leaveSwap)}>Leave the swap</button>
          </div>}
        </>}

        {drawn && s.entry && s.match && <>
          <span class="tag">Drawn · meet on {meet}</span>
          <div class="swap-pair">
            <div><p class="small">You're bringing</p><p class="h3">{s.entry.title}</p><p class="small">for {s.match.givesTo}</p></div>
            <div><p class="small">Coming to you</p><p class="h3">{s.match.receives.title}</p>
              <p class="small">{[s.match.receives.author, s.match.receives.condition, `from ${s.match.receives.from}`].filter(Boolean).join(' · ')}</p></div>
          </div>
          {s.match.receives.note && <p class="text swap-note">“{s.match.receives.note}”</p>}
          <div class="actions" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
            {s.entry.handed ? <span class="tag tag-muted">Handed over</span>
              : <button class="btn btn-sm" disabled={busy} onClick={() => { trackEvent('swap_handed'); act(() => markSwap('handed')); }}>I handed mine over</button>}
            {s.entry.received ? <button class="btn btn-ghost btn-sm" onClick={() => setAdding(true)}>Add to My books</button>
              : <button class={`btn btn-sm ${s.entry.handed ? '' : 'btn-ghost'}`} disabled={busy} onClick={() => { trackEvent('swap_received'); act(() => markSwap('received')).then(() => setAdding(true)); }}>I got my book</button>}
          </div>
        </>}

        {drawn && !s.entry && <>
          <p class="h3">This round has been drawn</p>
          <p class="text" style={{ marginTop: 4 }}>The next BookSwap in {s.city} opens next quarter.</p>
        </>}
      </div>
      {joining && <JoinSheet s={s} onClose={() => setJoining(false)} onDone={(n) => { set(n); setJoining(false); }} />}
      {adding && s.match && <AddBookSheet onClose={() => setAdding(false)} shelf="personal" presetTitle={s.match.receives.title} presetAuthor={s.match.receives.author} preferElsewhere />}
    </section>
  );
}

function JoinSheet({ s, onClose, onDone }: { s: SwapState; onClose: () => void; onDone: (n: SwapState) => void }) {
  const [title, setTitle] = useState(s.entry?.title ?? '');
  const [author, setAuthor] = useState(s.entry?.author ?? '');
  const [condition, setCondition] = useState(s.entry?.condition || 'Good');
  const [note, setNote] = useState(s.entry?.note ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: Event) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const n = await joinSwap({ title: title.trim(), author: author.trim(), condition, note: note.trim() });
      if (n.ok && n.entry) { trackEvent('swap_joined', s.city); onDone(n); }
      else setErr(n.reason === 'closed' ? 'This round has closed.' : 'Could not join. Try again.');
    } catch { setErr('Could not reach Nouveau. Check your connection.'); }
    finally { setBusy(false); }
  }
  return (
    <Sheet onClose={onClose} label="Join the BookSwap">
      <form onSubmit={submit}>
        <p class="eyebrow">BookSwap · {s.city}</p>
        <p class="text" style={{ marginTop: 0 }}>The book you'll bring to the meet. It goes to another reader for good.</p>
        <div class="field"><label for="st">Title</label><input id="st" class="input" value={title} maxLength={120} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} required /></div>
        <div class="field"><label for="sa">Author</label><input id="sa" class="input" value={author} maxLength={80} onInput={(e) => setAuthor((e.target as HTMLInputElement).value)} /></div>
        <div class="field"><label>Condition</label>
          <div class="chips">{CONDITIONS.map((c) => <button type="button" aria-pressed={condition === c} class="chip" onClick={() => setCondition(c)}>{c}</button>)}</div>
        </div>
        <div class="field"><label for="sn">A note for the next reader (optional)</label><textarea id="sn" class="input" rows={2} maxLength={200} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} placeholder="Why you loved it, or what to look out for" /></div>
        {err && <p class="small error">{err}</p>}
        <div class="actions">
          <button type="button" class="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
          <button class="btn btn-sm" type="submit" disabled={busy}>{s.entry ? 'Save' : 'Join'}</button>
        </div>
      </form>
    </Sheet>
  );
}
