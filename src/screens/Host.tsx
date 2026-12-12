// Host tools for a League club (Nouveau for clubs): identity, book of the month, events, quizzes,
// members' progress and Open League visibility. Opened with the host link (#host=<code>) or the host code.
import { useEffect, useState } from 'preact/hooks';
import { ACCENTS, BankSet, HostView, fetchQuizBank, forgetHost, getHostCode, hostAction, logoDataUrl, signInHost } from '../lib/clubspace';
import { ClubHeader } from '../components-clubspace';
import { Progress, Toast, pct } from '../components';
import { formatDate, todayIso } from '../lib/catalogue';
import { go } from '../lib/router';
import { IconBack } from '../lib/icons';
import { trackEvent } from '../lib/track';

type Q = { q: string; a: string; b: string; c: string; d: string; answer: string; explanation: string };
const blankQ = (): Q => ({ q: '', a: '', b: '', c: '', d: '', answer: 'A', explanation: '' });
const blankEvent = { date: '', time: '', title: '', venue: '', details: '', link: '' };

export function Host({ initial }: { initial?: string }) {
  const [view, setView] = useState<HostView | null | undefined>(undefined);
  const [code, setCode] = useState(initial ?? '');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    (async () => {
      const c = initial || (await getHostCode());
      if (!c) { setView(null); return; }
      const v = await signInHost(c).catch(() => null);
      setView(v);
      if (!v && initial) setToast("That host code didn't work. Check it, or ask Nouveau for a new one.");
    })();
  }, []);

  async function signIn(e: Event) {
    e.preventDefault(); setBusy(true);
    const v = await signInHost(code).catch(() => null);
    setBusy(false);
    if (v) { setView(v); trackEvent('host_signed_in', v.club.name); } else setToast("That host code didn't work. It's the 12-character code in your approval email.");
  }

  async function act(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try {
      const v = await hostAction(body);
      if (v.ok) { setView(v); setToast(ok); return true; }
      setToast(v.reason ? `Not saved: ${v.reason}.` : 'Not saved. Try again.');
    } catch { setToast("Couldn't reach Nouveau. Check your connection."); }
    finally { setBusy(false); }
    return false;
  }

  const back = <button class="row small" style={{ gap: 4, marginBottom: 24 }} onClick={() => go('/settings')}><span style={{ width: 18, height: 18, display: 'inline-flex' }}><IconBack /></span> Settings</button>;

  if (view === undefined) return <div class="page">{back}<p class="text">Opening host tools…</p></div>;
  if (view === null) return (
    <div class="page">
      {back}
      <h1 class="h1">Run your club</h1>
      <p class="text" style={{ marginTop: 8 }}>Host tools are for League club hosts. Enter the host code from your club's approval email.</p>
      <form onSubmit={signIn} class="card" style={{ marginTop: 24 }}>
        <div class="field" style={{ marginTop: 0 }}><label for="hc">Host code</label>
          <input id="hc" class="input code-input" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value.toUpperCase())} maxLength={14} autoComplete="off" autoCapitalize="characters" spellcheck={false} placeholder="12 characters" /></div>
        <div class="actions" style={{ justifyContent: 'flex-start' }}><button class="btn" disabled={busy || code.replace(/\W/g, '').length < 12}>Open host tools</button></div>
      </form>
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );

  return (
    <div class="page host">
      {back}
      <p class="eyebrow">Host tools</p>
      <ClubHeader club={{ ...view.club, joined: view.members.length }} />
      <ShareRow view={view} setToast={setToast} />
      <Identity view={view} busy={busy} act={act} />
      <BookForm view={view} busy={busy} act={act} />
      <Events view={view} busy={busy} act={act} />
      <Quizzes view={view} busy={busy} act={act} />
      <Members view={view} />
      <section class="section">
        <p class="eyebrow">Open League</p>
        <div class="card row" style={{ justifyContent: 'space-between' }}>
          <div><p class="h3">{view.club.visible ? 'Showing in the Open League' : 'Hidden from the Open League'}</p><p class="small" style={{ marginTop: 2 }}>Ranks clubs by the last 28 days of reading, quizzes and events.</p></div>
          <button class="btn btn-sm btn-ghost" disabled={busy} onClick={() => act({ type: 'clubsave', fields: { visible: !view.club.visible } }, view.club.visible ? 'Hidden from the Open League' : 'Showing in the Open League')}>{view.club.visible ? 'Hide' : 'Show'}</button>
        </div>
      </section>
      <section class="section">
        <button class="link" onClick={async () => { await forgetHost(); go('/settings'); }}>Sign out of host tools on this device</button>
      </section>
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );
}

type Props = { view: HostView; busy: boolean; act: (b: Record<string, unknown>, ok: string) => Promise<boolean> };

function ShareRow({ view, setToast }: { view: HostView; setToast: (t: string) => void }) {
  async function share() {
    const text = `Join ${view.club.name} on Nouveau: our book of the month, events and quizzes in one free app. Club code: ${view.club.code} (Library > League). Or open:`;
    try { if (navigator.share) { await navigator.share({ title: `${view.club.name} on Nouveau`, text, url: view.memberLink }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text} ${view.memberLink}`); setToast('Members\' link copied'); } catch { setToast(view.memberLink); }
  }
  return (
    <div class="actions" style={{ justifyContent: 'flex-start', marginTop: 14 }}>
      <button class="btn btn-sm" onClick={share}>Share members' link</button>
      <span class="small">Club code <b style={{ letterSpacing: 2 }}>{view.club.code}</b></span>
    </div>
  );
}

function Identity({ view, busy, act }: Props) {
  const [tagline, setTagline] = useState(view.club.tagline);
  const [accent, setAccent] = useState(view.club.accent || ACCENTS[0]);
  const [logo, setLogo] = useState(view.club.logo);
  const dirty = tagline !== view.club.tagline || accent !== (view.club.accent || ACCENTS[0]) || logo !== view.club.logo;
  return (
    <section class="section">
      <p class="eyebrow">Your club's look</p>
      <div class="card">
        <p class="small" style={{ margin: 0 }}>Your name, colour and logo lead your club page. Nouveau's mark stays alongside them.</p>
        <div class="field"><label for="tg">Tagline</label><input id="tg" class="input" maxLength={90} value={tagline} placeholder="e.g. Lagos reads loud" onInput={(e) => setTagline((e.target as HTMLInputElement).value)} /></div>
        <div class="field"><label>Club colour</label>
          <div class="swatches">{ACCENTS.map((c) => <button type="button" class="swatch" aria-label={c} aria-pressed={accent === c} style={{ background: c }} onClick={() => setAccent(c)} />)}</div></div>
        <div class="field"><label>Logo</label>
          <div class="row" style={{ gap: 12 }}>
            {logo ? <img class="club-mark" src={logo} alt="" width={48} height={48} style={{ width: 48, height: 48 }} /> : <span class="small">No logo yet: your initials show instead.</span>}
            <label class="btn btn-sm btn-ghost" style={{ cursor: 'pointer' }}>{logo ? 'Change' : 'Upload'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) setLogo(await logoDataUrl(f)); }} /></label>
            {logo && <button type="button" class="link" onClick={() => setLogo('')}>Remove</button>}
          </div></div>
        <div class="actions" style={{ justifyContent: 'flex-start' }}><button class="btn btn-sm" disabled={busy || !dirty} onClick={() => act({ type: 'clubsave', fields: { tagline, accent, logo } }, 'Club look saved')}>Save look</button></div>
      </div>
    </section>
  );
}

function BookForm({ view, busy, act }: Props) {
  const b = view.book;
  const [f, setF] = useState({ bookTitle: b?.title ?? '', bookAuthor: b?.author ?? '', bookCover: b?.cover ?? '', bookStarts: b?.starts ?? '', bookEnds: b?.ends ?? '' });
  const up = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  return (
    <section class="section">
      <p class="eyebrow">Book of the month</p>
      <div class="card">
        <p class="small" style={{ margin: 0 }}>Set the details only. Members add their own copy (ebook, audiobook or print), so no book files are shared.</p>
        <div class="field"><label for="bt">Title</label><input id="bt" class="input" maxLength={120} value={f.bookTitle} onInput={up('bookTitle')} /></div>
        <div class="field"><label for="ba">Author</label><input id="ba" class="input" maxLength={80} value={f.bookAuthor} onInput={up('bookAuthor')} /></div>
        <div class="row" style={{ gap: 12 }}>
          <div class="field" style={{ flex: 1 }}><label for="bs">Starts</label><input id="bs" type="date" class="input" value={f.bookStarts} onInput={up('bookStarts')} /></div>
          <div class="field" style={{ flex: 1 }}><label for="be">Ends</label><input id="be" type="date" class="input" value={f.bookEnds} onInput={up('bookEnds')} /></div>
        </div>
        <div class="field"><label for="bc">Cover image link (optional)</label><input id="bc" class="input" inputMode="url" placeholder="https://" value={f.bookCover} onInput={up('bookCover')} /></div>
        {b && f.bookTitle.trim().toLowerCase() !== b.title.toLowerCase() && <p class="small" style={{ marginTop: 12 }}>Changing the book starts a fresh month: progress, quizzes and the leaderboard follow the new title.</p>}
        <div class="actions" style={{ justifyContent: 'flex-start' }}><button class="btn btn-sm" disabled={busy || !f.bookTitle.trim()} onClick={() => act({ type: 'clubsave', fields: f }, 'Book of the month saved')}>Save book</button></div>
      </div>
    </section>
  );
}

function Events({ view, busy, act }: Props) {
  const [ev, setEv] = useState({ ...blankEvent });
  const [open, setOpen] = useState(false);
  const today = todayIso();
  const up = (k: keyof typeof ev) => (e: Event) => setEv({ ...ev, [k]: (e.target as HTMLInputElement).value });
  return (
    <section class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Events</p>{!open && <button class="link" onClick={() => setOpen(true)}>Add an event</button>}</div>
      {view.events.length ? <div>{view.events.map((e) => (
        <div class={`session ${e.date < today ? 'past' : ''}`}>
          <span class="h3" style={{ fontWeight: 400 }}>{e.title}</span>
          <span class="tag">{formatDate(e.date)}</span>
          <span class="when">{[e.time, e.venue].filter(Boolean).join(' · ')}</span>
          <span class="acts"><button class="link small" disabled={busy} onClick={() => act({ type: 'clubevent', op: 'delete', id: e.id }, 'Event removed')}>Remove</button></span>
        </div>
      ))}</div> : !open && <div class="card"><p class="text">No events yet. Meets, read-alongs and socials you add here show on your members' Club tab and count in the Open League.</p></div>}
      {open && (
        <div class="card" style={{ marginTop: 12 }}>
          <div class="field" style={{ marginTop: 0 }}><label for="et">Title</label><input id="et" class="input" maxLength={80} value={ev.title} placeholder="e.g. December meet" onInput={up('title')} /></div>
          <div class="row" style={{ gap: 12 }}>
            <div class="field" style={{ flex: 1 }}><label for="ed">Date</label><input id="ed" type="date" class="input" value={ev.date} onInput={up('date')} /></div>
            <div class="field" style={{ flex: 1 }}><label for="eh">Time</label><input id="eh" class="input" maxLength={30} value={ev.time} placeholder="4 PM WAT" onInput={up('time')} /></div>
          </div>
          <div class="field"><label for="ev">Venue or platform</label><input id="ev" class="input" maxLength={120} value={ev.venue} onInput={up('venue')} /></div>
          <div class="field"><label for="ex">Details (optional)</label><input id="ex" class="input" maxLength={500} value={ev.details} onInput={up('details')} /></div>
          <div class="field"><label for="el">Link (optional)</label><input id="el" class="input" inputMode="url" placeholder="https://" value={ev.link} onInput={up('link')} /></div>
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn btn-sm" disabled={busy || !ev.title.trim() || !ev.date} onClick={async () => { if (await act({ type: 'clubevent', event: ev }, 'Event added')) { setEv({ ...blankEvent }); setOpen(false); } }}>Add event</button>
            <button class="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Quizzes({ view, busy, act }: Props) {
  const [bank, setBank] = useState<BankSet[] | null>(null);
  const [writing, setWriting] = useState(false);
  const [name, setName] = useState('');
  const [unlock, setUnlock] = useState('25');
  const [shared, setShared] = useState(true);
  const [qs, setQs] = useState<Q[]>([blankQ()]);
  const book = view.book;
  useEffect(() => { if (book) fetchQuizBank(book.title).then(setBank); }, [book?.title, view.quizSets.length]);
  if (!book) return <section class="section"><p class="eyebrow">Quizzes</p><div class="card"><p class="text">Set your book of the month first. Quizzes belong to a book.</p></div></section>;
  const mineNames = new Set(view.quizSets.map((s) => s.set));
  const others = (bank ?? []).filter((s) => !s.id.startsWith(view.club.code + '|') && !mineNames.has(s.set));
  const setQ = (i: number, k: keyof Q, v: string) => setQs(qs.map((q, j) => j === i ? { ...q, [k]: v } : q));
  const valid = name.trim() && qs.every((q) => q.q.trim() && q.a.trim() && q.b.trim() && (q[q.answer.toLowerCase() as 'a'] || '').trim());

  return (
    <section class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Quizzes</p>{!writing && <button class="link" onClick={() => setWriting(true)}>Write a set</button>}</div>
      {view.quizSets.length ? <div class="quiz-list">{view.quizSets.map((s) => (
        <div class="card quiz-card">
          <div style={{ flex: 1, minWidth: 0 }}><p class="h3">{s.set}</p><p class="small" style={{ marginTop: 2 }}>{s.questions} question{s.questions === 1 ? "" : "s"} · unlocks at {s.unlock}%{s.from ? ' · from the shared bank' : s.shared ? ' · shared with other clubs' : ''}</p></div>
          <button class="link small" disabled={busy} onClick={() => act({ type: 'clubquiz', op: 'delete', set: s.set }, 'Quiz set removed')}>Remove</button>
        </div>
      ))}</div> : <div class="card"><p class="text">No quizzes for {book.title} yet. Use a ready-made set or write your own. Quizzes unlock as members read, so they never spoil the book.</p></div>}

      {others.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <p class="small" style={{ marginBottom: 8 }}>Ready-made sets for {book.title}</p>
          <div class="quiz-list">{others.map((s) => (
            <div class="card quiz-card">
              <div style={{ flex: 1, minWidth: 0 }}><p class="h3">{s.set}</p><p class="small" style={{ marginTop: 2 }}>{s.questions} question{s.questions === 1 ? "" : "s"} · by {s.by} · unlocks at {s.unlock}%</p></div>
              <button class="btn btn-sm" disabled={busy} onClick={() => act({ type: 'clubquiz', op: 'use', id: s.id }, `${s.set} added`)}>Use</button>
            </div>
          ))}</div>
        </div>
      )}

      {writing && (
        <div class="card" style={{ marginTop: 16 }}>
          <div class="row" style={{ gap: 12 }}>
            <div class="field" style={{ flex: 2, marginTop: 0 }}><label for="qn">Set name</label><input id="qn" class="input" maxLength={60} value={name} placeholder="e.g. Chapters 1 to 5" onInput={(e) => setName((e.target as HTMLInputElement).value)} /></div>
            <div class="field" style={{ flex: 1, marginTop: 0 }}><label for="qu">Unlocks at %</label><input id="qu" class="input" type="number" min={0} max={100} value={unlock} onInput={(e) => setUnlock((e.target as HTMLInputElement).value)} /></div>
          </div>
          {qs.map((q, i) => (
            <div class="q-edit">
              <div class="row" style={{ justifyContent: 'space-between' }}><p class="small" style={{ margin: 0 }}>Question {i + 1}</p>{qs.length > 1 && <button class="link small" onClick={() => setQs(qs.filter((_, j) => j !== i))}>Remove</button>}</div>
              <input class="input" maxLength={300} value={q.q} placeholder="Question" onInput={(e) => setQ(i, 'q', (e.target as HTMLInputElement).value)} />
              {(['a', 'b', 'c', 'd'] as const).map((k) => (
                <label class="q-opt"><input type="radio" name={`ans${i}`} checked={q.answer === k.toUpperCase()} onChange={() => setQ(i, 'answer', k.toUpperCase())} aria-label={`Option ${k.toUpperCase()} is correct`} />
                  <input class="input" maxLength={150} value={q[k]} placeholder={`Option ${k.toUpperCase()}${k > 'b' ? ' (optional)' : ''}`} onInput={(e) => setQ(i, k, (e.target as HTMLInputElement).value)} /></label>
              ))}
              <input class="input" maxLength={300} value={q.explanation} placeholder="Why it's right (optional)" onInput={(e) => setQ(i, 'explanation', (e.target as HTMLInputElement).value)} />
            </div>
          ))}
          <p class="small" style={{ marginTop: 8 }}>Tick the circle beside the correct option.</p>
          {qs.length < 15 && <button class="link" style={{ marginTop: 8 }} onClick={() => setQs([...qs, blankQ()])}>Add a question</button>}
          <label class="row small" style={{ gap: 8, marginTop: 16 }}><input type="checkbox" checked={shared} onChange={(e) => setShared((e.target as HTMLInputElement).checked)} /> Share this set with other clubs reading {book.title}</label>
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn btn-sm" disabled={busy || !valid} onClick={async () => {
              if (await act({ type: 'clubquiz', set: name, unlock: Number(unlock) || 0, shared, questions: qs }, 'Quiz set added')) { setWriting(false); setName(''); setQs([blankQ()]); }
            }}>Save set</button>
            <button class="btn btn-sm btn-ghost" onClick={() => setWriting(false)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Members({ view }: { view: HostView }) {
  const list = [...view.members].sort((a, b) => (b.progress ?? -1) - (a.progress ?? -1));
  return (
    <section class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Members</p><span class="small">{view.members.length} on the app</span></div>
      {list.length ? <div class="card" style={{ padding: '4px 20px' }}>{list.map((m) => (
        <div class="member-row">
          <span class="h3" style={{ fontWeight: 400 }}>{m.name}</span>
          {view.book ? (m.progress === null ? <span class="small">Not started</span> : <span class="member-prog"><Progress value={m.progress} /><span class="small">{pct(m.progress)}</span></span>) : null}
        </div>
      ))}</div> : <div class="card"><p class="text">No members yet. Share your members' link in your club's group chat.</p></div>}
      {view.book && <p class="small" style={{ marginTop: 8 }}>Progress on {view.book.title}, shared from each member's app.</p>}
    </section>
  );
}
