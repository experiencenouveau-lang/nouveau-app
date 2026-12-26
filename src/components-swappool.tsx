import { useEffect, useRef, useState } from 'preact/hooks';
import { Sheet } from './components';
import { formatDate } from './lib/catalogue';
import { CONDITIONS } from './lib/swap';
import { coverUrl, findEditions, listBook, reportProblem, saveWishes, shrinkPhoto, withdrawBook, type Edition, type MyListing, type PoolState } from './lib/swappool';
import { trackEvent } from './lib/track';

function Cover({ id, title, small }: { id: string; title: string; small?: boolean }) {
  const [bad, setBad] = useState(false);
  const w = small ? 44 : 72, h = Math.round(w * 1.45);
  const u = coverUrl(id, small ? 'S' : 'M');
  if (u && !bad) return <img src={u} alt="" width={w} height={h} loading="lazy" onError={() => setBad(true)} style={{ width: w, height: h, objectFit: 'cover', borderRadius: 3, flex: 'none' }} />;
  return <div aria-hidden="true" style={{ width: w, height: h, flex: 'none', borderRadius: 3, background: '#28326F', color: '#fff', padding: 6, boxSizing: 'border-box', fontFamily: 'Fraunces, Georgia, serif', fontStyle: 'italic', fontSize: small ? 8 : 11, lineHeight: 1.15, overflow: 'hidden' }}>{title}</div>;
}

/** Club tab: the city's BookSwap shelf (pool mode). */
export function PoolCard({ s, set }: { s: PoolState; set: (n: PoolState) => void }) {
  const [listing, setListing] = useState<MyListing | null | 'new'>(null);
  const [browsing, setBrowsing] = useState(false);
  const [reporting, setReporting] = useState(false);
  if (!s.city) return null;
  const r = s.round, m = s.match;
  return (
    <section class="section">
      <p class="eyebrow">BookSwap · {s.city}</p>
      <div class="card swap-card">
        <p class="small" style={{ margin: '0 0 8px' }}><a class="link" href="#/stores">Bookstores near you</a> · some are BookSwap drop-off points</p>
        <p class="h3">{s.count ? `${s.count} ${s.count === 1 ? 'book' : 'books'} on the shelf in ${s.city}` : `Start the ${s.city} shelf`}</p>
        {(s.soon || r) && <p style={{ margin: '6px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>{!r && <span class="tag tag-accent">Swap coming soon</span>}<span class="tag tag-muted">Hosted by Nouveau</span></p>}
        {!r && <p class="text" style={{ marginTop: 6 }}>List a printed book you're happy to pass on. When the shelf is ready, Nouveau announces a swap and everyone picks up to 3 books they'd like.</p>}
        {r && r.open && <p class="text" style={{ marginTop: 6 }}>A swap is on. Pick up to 3 books you'd like before {formatDate(r.closes)}{r.meet ? `; books change hands around ${formatDate(r.meet)}` : ''}. You've picked {s.wishes.length}.</p>}
        {r && !r.open && /^open$/i.test(r.status) && <p class="text" style={{ marginTop: 6 }}>Matching everyone now. Check back soon.</p>}
        {r && /^too few$/i.test(r.status) && <p class="text" style={{ marginTop: 6 }}>Not enough readers joined this swap. Your books are back on the shelf for the next one.</p>}
        {m && <div class="swap-pair">
          {m.giving && <div><p class="small">You're giving</p><p class="h3">{m.giving.title}</p></div>}
          {m.receiving && <div><p class="small">Coming to you, from {m.receiving.from}</p><p class="h3">{m.receiving.title}</p><p class="small">{[m.receiving.author, m.receiving.condition].filter(Boolean).join(' · ')}</p>
            {m.receiving.photo && <img src={m.receiving.photo} alt={`Photo of the copy of ${m.receiving.title} coming to you`} style={{ width: '100%', maxWidth: 220, borderRadius: 8, marginTop: 8 }} />}</div>}
        </div>}
        {m && <p class="small" style={{ marginTop: 10 }}>Nouveau will message you to arrange the handover at a public place. Never share your home address.</p>}
        <div class="actions" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
          <button class="btn btn-sm" onClick={() => setListing('new')}>List a book</button>
          {s.shelf.length > 0 && <button class="btn btn-ghost btn-sm" onClick={() => setBrowsing(true)}>{r && r.open ? 'Pick books' : 'Browse the shelf'}</button>}
          {(m || r) && <button class="link" onClick={() => setReporting(true)}>Report a problem</button>}
        </div>
        {s.mine.length > 0 && <div style={{ marginTop: 14 }}>
          <p class="small">Your books</p>
          {s.mine.map((b) => <div class="row" style={{ gap: 12, marginTop: 8, alignItems: 'center' }}>
            <Cover id={b.cover} title={b.title} small />
            <div style={{ flex: 1, minWidth: 0 }}><p class="h3" style={{ margin: 0 }}>{b.title}</p>
              <p class="small" style={{ margin: 0 }}>{b.status === 'Listed' ? b.condition : b.status === 'Locked' ? 'In this swap' : b.status === 'Hidden' ? `Hidden${b.reason ? ': ' + b.reason : ''}` : b.status}</p></div>
            {b.editable && <button class="link" onClick={() => setListing(b)}>Edit</button>}
          </div>)}
        </div>}
      </div>
      {listing && <ListSheet s={s} book={listing === 'new' ? null : listing} onClose={() => setListing(null)} onDone={(n) => { set(n); setListing(null); }} />}
      {browsing && <ShelfSheet s={s} onClose={() => setBrowsing(false)} onDone={(n) => { set(n); setBrowsing(false); }} />}
      {reporting && <ReportSheet onClose={() => setReporting(false)} />}
    </section>
  );
}

function ListSheet({ s, book, onClose, onDone }: { s: PoolState; book: MyListing | null; onClose: () => void; onDone: (n: PoolState) => void }) {
  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [condition, setCondition] = useState(book?.condition || 'Good');
  const [note, setNote] = useState(book?.note ?? '');
  const [cover, setCover] = useState(book?.cover ?? '');
  const [editions, setEditions] = useState<Edition[]>([]);
  const [photo, setPhoto] = useState('');
  const [photo2, setPhoto2] = useState('');
  const [number, setNumber] = useState('');
  const [keep, setKeep] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef<number>();
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (book && title === book.title) return;
    timer.current = window.setTimeout(() => { findEditions(title).then(setEditions); }, 500);
  }, [title]);
  async function pick(e: Event, which: 1 | 2) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try { const d = await shrinkPhoto(f); which === 1 ? setPhoto(d) : setPhoto2(d); setErr(''); }
    catch { setErr('Use a JPEG or PNG photo.'); }
  }
  async function submit(e: Event) {
    e.preventDefault();
    if (!book && !photo) { setErr('Add a photo of the front cover of your copy.'); return; }
    setBusy(true); setErr('');
    try {
      const n = await listBook({ id: book?.id, title: title.trim(), author: author.trim(), condition, note: note.trim(), cover, photo: photo || undefined, photo2: photo2 || undefined,
        number: s.hasNumber ? undefined : number.trim(), keep });
      if (n.ok) { trackEvent(book ? 'swap_edit' : 'swap_list', s.city); onDone(n); } else setErr(n.reason || 'Could not save. Try again.');
    } catch { setErr('Could not reach Nouveau. Check your connection.'); }
    finally { setBusy(false); }
  }
  async function withdraw() {
    if (!book) return;
    setBusy(true);
    try { const n = await withdrawBook(book.id); if (n.ok) onDone(n); else setErr(n.reason || 'Could not remove it.'); } finally { setBusy(false); }
  }
  return (
    <Sheet onClose={onClose} label={book ? 'Edit your book' : 'List a book'}>
      <form onSubmit={submit}>
        <p class="eyebrow">BookSwap · {s.city}</p>
        <p class="text" style={{ marginTop: 0 }}>Printed books only. No photocopies or pirated copies.</p>
        <div class="field"><label for="pt">Title</label><input id="pt" class="input" value={title} maxLength={120} required onInput={(e) => { setTitle((e.target as HTMLInputElement).value); setCover(''); }} /></div>
        {editions.length > 0 && <div class="field"><label>Tap your edition's cover</label>
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
            {editions.map((ed) => <button type="button" aria-pressed={cover === ed.cover} aria-label={`${ed.title}${ed.author ? ' by ' + ed.author : ''}`}
              onClick={() => { setCover(ed.cover); if (!author) setAuthor(ed.author); }}
              style={{ padding: 0, border: cover === ed.cover ? '3px solid #E07A2E' : '3px solid transparent', borderRadius: 6, background: 'none', minHeight: 44 }}><Cover id={ed.cover} title={ed.title} /></button>)}
          </div><span class="small">Covers from Open Library. No match? We'll design one.</span></div>}
        <div class="field"><label for="pa">Author</label><input id="pa" class="input" value={author} maxLength={80} onInput={(e) => setAuthor((e.target as HTMLInputElement).value)} /></div>
        <div class="field"><label>Condition</label>
          <div class="chips">{CONDITIONS.map((c) => <button type="button" aria-pressed={condition === c} class="chip" onClick={() => setCondition(c)}>{c}</button>)}</div></div>
        <div class="field"><label for="pp">{book ? 'Replace the photo (optional)' : 'Photo of your copy\'s front cover'}</label>
          <input id="pp" type="file" accept="image/jpeg,image/png,image/*" onChange={(e) => pick(e, 1)} />
          <span class="small">Photograph the book only. No faces, documents or home details. Only Nouveau and the reader matched with you see it.</span>
          {photo && <img src={photo} alt="Your photo" style={{ width: 96, borderRadius: 6, marginTop: 6 }} />}</div>
        <div class="field"><label for="pp2">A photo of its condition (optional)</label><input id="pp2" type="file" accept="image/jpeg,image/png,image/*" onChange={(e) => pick(e, 2)} /></div>
        <div class="field"><label for="pn">A note for the next reader (optional)</label><textarea id="pn" class="input" rows={2} maxLength={200} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} placeholder="Why you loved it" /></div>
        {!s.hasNumber && <div class="field"><label for="pw">WhatsApp or phone number</label>
          <input id="pw" class="input" type="tel" inputMode="tel" autoComplete="tel" value={number} maxLength={20} required onInput={(e) => setNumber((e.target as HTMLInputElement).value)} />
          <span class="small">Used only by Nouveau to arrange your swap. Never shown to other members.</span>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={keep} onChange={(e) => setKeep((e.target as HTMLInputElement).checked)} /> Keep it on file for future swaps</label></div>}
        {err && <p class="small error" role="alert">{err}</p>}
        <div class="actions">
          {book && <button type="button" class="link" disabled={busy} onClick={withdraw}>Take it off the shelf</button>}
          <button type="button" class="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
          <button class="btn btn-sm" type="submit" disabled={busy}>{busy ? 'Saving…' : book ? 'Save' : 'List it'}</button>
        </div>
      </form>
    </Sheet>
  );
}

function ShelfSheet({ s, onClose, onDone }: { s: PoolState; onClose: () => void; onDone: (n: PoolState) => void }) {
  const open = !!(s.round && s.round.open);
  const [picked, setPicked] = useState<string[]>(s.wishes);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toggle = (id: string) => setPicked((p) => p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]);
  async function save() {
    setBusy(true); setErr('');
    try { const n = await saveWishes(picked); if (n.ok) { trackEvent('swap_wish', String(picked.length)); onDone(n); } else setErr(n.reason || 'Could not save.'); } finally { setBusy(false); }
  }
  return (
    <Sheet onClose={onClose} label={`The ${s.city} shelf`}>
      <p class="eyebrow">The {s.city} shelf</p>
      {open && <p class="text" style={{ marginTop: 0 }}>Pick up to 3 you'd like. We match wishes first. {picked.length}/3</p>}
      {s.shelf.map((b) => <div class="row" style={{ gap: 12, padding: '10px 0', borderBottom: '1px solid var(--line)', alignItems: 'center' }}>
        <Cover id={b.cover} title={b.title} small />
        <div style={{ flex: 1, minWidth: 0 }}><p class="h3" style={{ margin: 0 }}>{b.title}</p>
          <p class="small" style={{ margin: 0 }}>{[b.author, b.condition, b.mine ? 'yours' : `from ${b.giver}`, b.days < 1 ? 'listed today' : `${b.days} ${b.days === 1 ? 'day' : 'days'} on the shelf`].filter(Boolean).join(' · ')}</p>
          {b.note && <p class="small" style={{ margin: '2px 0 0' }}>“{b.note}”</p>}</div>
        {open && !b.mine && <button class="chip" aria-pressed={picked.includes(b.id)} onClick={() => toggle(b.id)} style={{ minHeight: 44 }}>{picked.includes(b.id) ? 'Picked' : 'Pick'}</button>}
      </div>)}
      {err && <p class="small error" role="alert">{err}</p>}
      <div class="actions">
        <button class="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        {open && <button class="btn btn-sm" disabled={busy} onClick={save}>Save my picks</button>}
      </div>
    </Sheet>
  );
}

function ReportSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  async function send(e: Event) {
    e.preventDefault(); setBusy(true);
    try { const n = await reportProblem(text.trim()); if (n.ok) setDone(true); } finally { setBusy(false); }
  }
  return (
    <Sheet onClose={onClose} label="Report a problem">
      {done ? <><p class="h3">Thanks. Nouveau will get back to you.</p><div class="actions"><button class="btn btn-sm" onClick={onClose}>Close</button></div></> :
      <form onSubmit={send}>
        <p class="eyebrow">Report a problem</p>
        <p class="text" style={{ marginTop: 0 }}>A no-show, a book that doesn't match its photo, or anything that felt wrong. This goes to Nouveau only.</p>
        <div class="field"><label for="rp">What happened?</label><textarea id="rp" class="input" rows={4} maxLength={600} required value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} /></div>
        <div class="actions"><button type="button" class="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button><button class="btn btn-sm" type="submit" disabled={busy}>Send</button></div>
      </form>}
    </Sheet>
  );
}
