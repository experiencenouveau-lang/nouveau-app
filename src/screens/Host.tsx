// Host tools for a League club (Nouveau for clubs): a three-step setup, book of the month, events, quizzes,
// members' progress, the club's look and Open League visibility. Opened with the host link (#host=<code>) or the host code.
import { useEffect, useState } from 'preact/hooks';
import { ACCENTS, BankSet, HostView, isOwnBooks, fetchQuizBank, forgetHost, getHostCode, hostAction, hostEmails, logoDataUrl, signInHost } from '../lib/clubspace';
import { ClubHeader } from '../components-clubspace';
import { ConfirmSheet, Progress, Toast, pct } from '../components';
import { formatDate, todayIso } from '../lib/catalogue';
import { go } from '../lib/router';
import { IconBack } from '../lib/icons';
import { trackEvent } from '../lib/track';
import { getSettings, saveSettings } from '../lib/db';

type Q = { q: string; a: string; b: string; c: string; d: string; answer: string; explanation: string };
type Ev = { date: string; time: string; title: string; venue: string; details: string; link: string };
const blankQ = (): Q => ({ q: '', a: '', b: '', c: '', d: '', answer: 'A', explanation: '' });
const blankEvent: Ev = { date: '', time: '', title: '', venue: '', details: '', link: '' };

/** Warns before leaving the page with unsaved changes (closing the tab or reloading). */
function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
}

async function markOnboarded() { const s = await getSettings(); if (!s.onboarded) await saveSettings({ ...s, onboarded: true }); }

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
      if (v) await markOnboarded();
      else if (initial) setToast("That host code didn't work. Check it, or ask Nouveau for a new one.");
    })();
  }, []);

  async function signIn(e: Event) {
    e.preventDefault(); setBusy(true);
    const v = await signInHost(code).catch(() => null);
    setBusy(false);
    if (v) { setView(v); await markOnboarded(); trackEvent('host_signed_in', v.club.name); } else setToast("That host code didn't work. It's the 12-character code in your host email.");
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

  const back = <button class="row small" style={{ gap: 4, marginBottom: 24, minHeight: 44 }} onClick={() => go('/club')}><span style={{ width: 18, height: 18, display: 'inline-flex' }}><IconBack /></span> Club</button>;

  if (view === undefined) return <div class="page">{back}<p class="text">Opening host tools…</p></div>;
  if (view === null) return (
    <div class="page">
      {back}
      <h1 class="h1">Run your club</h1>
      <p class="text" style={{ marginTop: 8 }}>Host tools are for League club hosts. Enter the host code from your club's host email.</p>
      <form onSubmit={signIn} class="card" style={{ marginTop: 24 }}>
        <div class="field" style={{ marginTop: 0 }}><label for="hc">Host code</label>
          <input id="hc" class="input host-code" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value.toUpperCase())} maxLength={14} autoComplete="off" autoCapitalize="characters" spellcheck={false} placeholder="12 characters" /></div>
        <div class="actions" style={{ justifyContent: 'flex-start' }}><button class="btn" disabled={busy || code.replace(/\W/g, '').length < 12}>Open host tools</button></div>
      </form>
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );

  const own = isOwnBooks(view.club);
  return (
    <div class="page host">
      {back}
      <p class="eyebrow">Host tools</p>
      <ClubHeader club={{ ...view.club, joined: view.members.length }} />
      {view.me && !view.me.main && <p class="small" style={{ marginTop: 8 }}>Signed in as co-host{view.me.name ? `: ${view.me.name}` : ''}. The main host manages co-hosts.</p>}
      <Setup view={view} setToast={setToast} />
      <Format view={view} busy={busy} act={act} />
      {!own && <BookForm view={view} busy={busy} act={act} />}
      {!own && view.book && <NextBook view={view} busy={busy} act={act} />}
      {!own && (view.past ?? []).length > 0 && <PastReads view={view} />}
      {own && <OwnMonth view={view} />}
      <Events view={view} busy={busy} act={act} />
      {!own && <Quizzes view={view} busy={busy} act={act} />}
      <Members view={view} busy={busy} act={act} setToast={setToast} />
      <Identity view={view} busy={busy} act={act} />
      {view.me?.main !== false && <CoHosts view={view} busy={busy} act={act} />}
      {view.me?.main !== false && (view.recent ?? []).length > 0 && <Recent view={view} />}
      <section class="section">
        <p class="eyebrow">Open League</p>
        <label class="card row" style={{ justifyContent: 'space-between', cursor: 'pointer' }}>
          <span><span class="h3" style={{ display: 'block' }}>Show my club in the Open League</span><span class="small">Ranks clubs by the last 28 days of reading, quizzes and events.</span></span>
          <input type="checkbox" role="switch" checked={view.club.visible} disabled={busy} style={{ width: 24, height: 24, flex: 'none', accentColor: '#E07A2E' }}
            onChange={(e) => act({ type: 'clubsave', fields: { visible: (e.target as HTMLInputElement).checked } }, (e.target as HTMLInputElement).checked ? 'Showing in the Open League' : 'Hidden from the Open League')} />
        </label>
      </section>
      <section class="section">
        <button class="link" style={{ minHeight: 44 }} onClick={async () => { await forgetHost(); go('/settings'); }}>Sign out of host tools on this device</button>
      </section>
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );
}

type Props = { view: HostView; busy: boolean; act: (b: Record<string, unknown>, ok: string) => Promise<boolean> };

/** Three steps, in the order that works: a book first, then members, then something to do together. */
function Setup({ view, setToast }: { view: HostView; setToast: (t: string) => void }) {
  const own = isOwnBooks(view.club);
  const steps = [
    { done: !!view.club.formatSet || !!view.book, label: 'Choose how your club reads', target: 'host-format' },
    own ? { done: view.events.length > 0, label: 'Add a reading session', target: 'host-events' } : { done: !!view.book, label: 'Set your book of the month', target: 'host-book' },
    { done: view.members.length > 0, label: "Share your members' link", target: 'host-share' },
    ...(own ? [] : [{ done: view.events.length > 0 || view.quizSets.length > 0, label: 'Add an event or a quiz', target: 'host-events' }]),
  ];
  async function share() {
    const text = own ? `Join ${view.club.name} on Nouveau: our reading sessions, what everyone's reading and our club's reading time, in one free app. Club code: ${view.club.code} (Library > League). Or open:`
      : `Join ${view.club.name} on Nouveau: our book of the month, events and quizzes in one free app. Club code: ${view.club.code} (Library > League). Or open:`;
    try { if (navigator.share) { await navigator.share({ title: `${view.club.name} on Nouveau`, text, url: view.memberLink }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text} ${view.memberLink}`); setToast("Members' link copied"); } catch { setToast(view.memberLink); }
  }
  async function copyCode() { try { await navigator.clipboard.writeText(view.club.code); setToast('Club code copied'); } catch { setToast(view.club.code); } }
  const allDone = steps.every((s) => s.done);
  return (
    <section class="section" style={{ marginTop: 20 }}>
      {!allDone && (
        <div class="card">
          <p class="h3">Get your club going</p>
          <ol class="setup-steps">
            {steps.map((s, i) => (
              <li class={s.done ? 'done' : ''}><span class="setup-num" aria-hidden="true">{s.done ? '✓' : i + 1}</span>
                <button class="setup-link" onClick={() => document.getElementById(s.target)?.scrollIntoView({ behavior: 'smooth' })}>{s.label}{s.done && <span class="visually-hidden"> (done)</span>}</button></li>
            ))}
          </ol>
        </div>
      )}
      <div id="host-share" class="card" style={{ marginTop: 12 }}>
        <p class="small" style={{ margin: 0 }}>{view.book || isOwnBooks(view.club) ? 'Members join with your link or club code.' : 'Set your book first, so members land on something to read.'}</p>
        <div class="row" style={{ justifyContent: 'space-between', marginTop: 12, flexWrap: 'wrap', gap: 10 }}>
          <button class="btn btn-sm" onClick={share}>Share members' link</button>
          <button class="btn btn-sm btn-ghost" onClick={copyCode} aria-label={`Copy club code ${view.club.code}`}>Club code <b style={{ letterSpacing: 2, marginLeft: 6 }}>{view.club.code}</b></button>
        </div>
      </div>
    </section>
  );
}

function Identity({ view, busy, act }: Props) {
  const start = view.club.accent || ACCENTS[0].hex;
  const [tagline, setTagline] = useState(view.club.tagline);
  const [accent, setAccent] = useState(start);
  const [logo, setLogo] = useState(view.club.logo);
  const dirty = tagline !== view.club.tagline || accent !== start || logo !== view.club.logo;
  useUnsaved(dirty);
  return (
    <section class="section">
      <p class="eyebrow">Your club's look</p>
      <div class="card">
        <p class="small" style={{ margin: 0 }}>Your name, colour and logo lead your club page. Nouveau's mark stays alongside them.</p>
        <div class="field"><label for="tg">Tagline</label><input id="tg" class="input" maxLength={90} value={tagline} placeholder="e.g. Reading together since 2019" onInput={(e) => setTagline((e.target as HTMLInputElement).value)} /></div>
        <div class="field"><label id="clr">Club colour</label>
          <div class="swatches" role="radiogroup" aria-labelledby="clr">{ACCENTS.map((c) => <button type="button" role="radio" class="swatch" aria-label={c.name} title={c.name} aria-checked={accent === c.hex} aria-pressed={accent === c.hex} style={{ background: c.hex }} onClick={() => setAccent(c.hex)} />)}</div></div>
        <div class="field"><label>Logo</label>
          <div class="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            {logo ? <img class="club-mark" src={logo} alt="" width={48} height={48} style={{ width: 48, height: 48 }} /> : <span class="small">No logo yet: your initials show instead.</span>}
            <label class="btn btn-sm btn-ghost" style={{ cursor: 'pointer' }}>{logo ? 'Change' : 'Upload'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) setLogo(await logoDataUrl(f)); }} /></label>
            {logo && <button type="button" class="btn btn-sm btn-ghost" onClick={() => setLogo('')}>Remove</button>}
          </div></div>
        <div class="actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
          <button class="btn btn-sm" disabled={busy || !dirty} onClick={() => act({ type: 'clubsave', fields: { tagline, accent, logo } }, 'Club look saved')}>Save look</button>
          {dirty && <span class="small">Unsaved changes</span>}
        </div>
      </div>
    </section>
  );
}

function BookForm({ view, busy, act }: Props) {
  const b = view.book;
  const init = { bookTitle: b?.title ?? '', bookAuthor: b?.author ?? '', bookCover: b?.cover ?? '', bookStarts: b?.starts ?? '', bookEnds: b?.ends ?? '' };
  const [f, setF] = useState(init);
  const [mode, setMode] = useState<'edit' | 'new'>(b ? 'edit' : 'new');
  useEffect(() => { setF(init); setMode(view.book ? 'edit' : 'new'); }, [view.book?.id, view.book?.title]);
  const dirty = JSON.stringify(f) !== JSON.stringify(init);
  useUnsaved(dirty);
  const up = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  const datesBad = !!(f.bookStarts && f.bookEnds && f.bookEnds < f.bookStarts);
  return (
    <section id="host-book" class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Book of the month</p>
        {b && mode === 'edit' && <button class="btn btn-sm btn-ghost" onClick={() => { setMode('new'); setF({ bookTitle: '', bookAuthor: '', bookCover: '', bookStarts: '', bookEnds: '' }); }}>Start a new book</button>}
        {b && mode === 'new' && <button class="btn btn-sm btn-ghost" onClick={() => { setMode('edit'); setF(init); }}>Cancel</button>}
      </div>
      <div class="card">
        <p class="small" style={{ margin: 0 }}>{mode === 'new' && b ? 'A new book starts a new month: fresh progress, quizzes and leaderboard. This book moves to your past reads.' : 'Set the details only. Members add their own copy (ebook, audiobook or print), so no book files are shared.'}</p>
        <div class="field"><label for="bt">Title</label><input id="bt" class="input" maxLength={120} value={f.bookTitle} onInput={up('bookTitle')} /></div>
        <div class="field"><label for="ba">Author</label><input id="ba" class="input" maxLength={80} value={f.bookAuthor} onInput={up('bookAuthor')} /></div>
        <div class="row" style={{ gap: 12 }}>
          <div class="field" style={{ flex: 1 }}><label for="bs">Starts</label><input id="bs" type="date" class="input" value={f.bookStarts} onInput={up('bookStarts')} /></div>
          <div class="field" style={{ flex: 1 }}><label for="be">Ends</label><input id="be" type="date" class="input" min={f.bookStarts || undefined} value={f.bookEnds} onInput={up('bookEnds')} /></div>
        </div>
        {datesBad && <p class="small" style={{ color: '#B4441A', marginTop: 8 }}>The end date is before the start date.</p>}
        <div class="field"><label for="bc">Cover image link (optional)</label><input id="bc" class="input" inputMode="url" placeholder="https://" value={f.bookCover} onInput={up('bookCover')} /></div>
        {mode === 'edit' && b && <p class="small" style={{ marginTop: 12 }}>Fixing a typo here keeps this month's progress, quizzes and scores.</p>}
        <div class="actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
          <button class="btn btn-sm" disabled={busy || !f.bookTitle.trim() || datesBad || (!dirty && mode === 'edit')} onClick={() => act({ type: 'clubsave', fields: { ...f, newBook: mode === 'new' } }, mode === 'new' && b ? 'New book of the month set' : 'Book of the month saved')}>{mode === 'new' && b ? 'Start this book' : 'Save book'}</button>
          {dirty && <span class="small">Unsaved changes</span>}
        </div>
      </div>
    </section>
  );
}

/** The book after this one. It starts by itself on its start date, or when this month's book ends. */
function NextBook({ view, busy, act }: Props) {
  const n = view.next ?? null;
  const init = { title: n?.title ?? '', author: n?.author ?? '', cover: n?.cover ?? '', starts: n?.starts ?? '', ends: n?.ends ?? '' };
  const [f, setF] = useState(init);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'start' | 'remove' | null>(null);
  useEffect(() => { setF(init); setEditing(false); }, [n?.id, n?.title, n?.starts]);
  const dirty = JSON.stringify(f) !== JSON.stringify(init);
  useUnsaved(editing && dirty);
  const up = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  const today = todayIso();
  const datesBad = !!(f.starts && f.ends && f.ends < f.starts);
  const when = n ? (n.starts ? `Starts by itself on ${formatDate(n.starts)}.` : view.book?.ends ? `Starts by itself after ${formatDate(view.book.ends)}, when this book ends.` : 'Set an end date for this month\'s book, or a start date here, and it starts by itself.') : '';
  return (
    <section id="host-next" class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Up next</p>
        {n && !editing && <button class="btn btn-sm btn-ghost" onClick={() => setEditing(true)}>Edit</button>}
        {!n && !editing && <button class="btn btn-sm btn-ghost" onClick={() => setEditing(true)}>Add the next book</button>}
      </div>
      {!editing && n && (
        <div class="card">
          <p class="h3">{n.title}</p>
          {n.author && <p class="small" style={{ margin: '2px 0 0' }}>{n.author}</p>}
          <p class="small" style={{ marginTop: 10 }}>{when} Members see it as up next on the Club tab.</p>
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn btn-sm" disabled={busy} onClick={() => setConfirm('start')}>Start it now</button>
            <button class="btn btn-sm btn-ghost" disabled={busy} onClick={() => setConfirm('remove')}>Remove</button>
          </div>
        </div>
      )}
      {!editing && !n && <div class="card"><p class="text">Line up next month's book so your club moves straight on to it. It starts by itself, and this month's book goes to your past reads.</p></div>}
      {editing && (
        <div class="card">
          <div class="field" style={{ marginTop: 0 }}><label for="nt">Title</label><input id="nt" class="input" maxLength={120} value={f.title} onInput={up('title')} /></div>
          <div class="field"><label for="na">Author</label><input id="na" class="input" maxLength={80} value={f.author} onInput={up('author')} /></div>
          <div class="row" style={{ gap: 12 }}>
            <div class="field" style={{ flex: 1 }}><label for="ns">Starts</label><input id="ns" type="date" class="input" min={today} value={f.starts} onInput={up('starts')} /></div>
            <div class="field" style={{ flex: 1 }}><label for="ne">Ends</label><input id="ne" type="date" class="input" min={f.starts || today} value={f.ends} onInput={up('ends')} /></div>
          </div>
          {datesBad && <p class="small" style={{ color: '#B4441A', marginTop: 8 }}>The end date is before the start date.</p>}
          <p class="small" style={{ marginTop: 8 }}>No start date? It starts the day after this month's book ends.</p>
          <div class="field"><label for="nc">Cover image link (optional)</label><input id="nc" class="input" inputMode="url" placeholder="https://" value={f.cover} onInput={up('cover')} /></div>
          <div class="actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button class="btn btn-sm" disabled={busy || !f.title.trim() || datesBad || (!!n && !dirty)} onClick={async () => { if (await act({ type: 'clubsave', fields: { next: f } }, n ? 'Up next saved' : 'Next book lined up')) setEditing(false); }}>{n ? 'Save' : 'Line it up'}</button>
            <button class="btn btn-sm btn-ghost" onClick={() => { setF(init); setEditing(false); }}>Cancel</button>
          </div>
        </div>
      )}
      {confirm === 'start' && n && <ConfirmSheet title={`Start ${n.title} now?`} text={`${view.book?.title ?? "This month's book"} moves to your past reads. Progress, quizzes and the club leaderboard start fresh for ${n.title}.`} action="Start now" onClose={() => setConfirm(null)} onConfirm={async () => { setConfirm(null); await act({ type: 'clubsave', fields: { startNext: true } }, `${n.title} is your book of the month`); }} />}
      {confirm === 'remove' && n && <ConfirmSheet title={`Remove ${n.title}?`} text="It comes off up next. You can line up another book any time." action="Remove" onClose={() => setConfirm(null)} onConfirm={async () => { setConfirm(null); await act({ type: 'clubsave', fields: { next: null } }, 'Removed from up next'); }} />}
    </section>
  );
}

function PastReads({ view }: { view: HostView }) {
  const past = view.past ?? [];
  return (
    <section class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Past reads</p><span class="small">{past.length} book{past.length === 1 ? '' : 's'}</span></div>
      <div class="card" style={{ padding: '4px 20px' }}>
        {past.map((b) => <div class="shelf-row"><div style={{ minWidth: 0 }}><p class="h3" style={{ fontSize: 16 }}>{b.title}</p><p class="small" style={{ margin: '2px 0 0' }}>{[b.author, [b.starts && formatDate(b.starts), b.ends && formatDate(b.ends)].filter(Boolean).join(' to ')].filter(Boolean).join(' · ')}</p></div></div>)}
      </div>
      <p class="small" style={{ marginTop: 8 }}>Your members see these on the Club tab and in the Library.</p>
    </section>
  );
}

/** One book together, or everyone reads their own. Members see the club the way the host chooses here. */
function Format({ view, busy, act }: Props) {
  const own = isOwnBooks(view.club);
  const [confirm, setConfirm] = useState<'shared' | 'own' | null>(null);
  const choose = (f: 'shared' | 'own') => {
    if (view.club.formatSet && f !== view.club.format) return setConfirm(f);
    if (!view.club.formatSet || f !== view.club.format) void act({ type: 'clubsave', fields: { clubFormat: f } }, f === 'own' ? 'Your club reads their own books' : 'Your club reads one book together');
  };
  const opt = (f: 'shared' | 'own', title: string, text: string) => {
    const on = view.club.formatSet ? view.club.format === f : false;
    return (
      <button class={`card format-opt${on ? ' on' : ''}`} disabled={busy} aria-pressed={on} onClick={() => choose(f)}>
        <span class="h3" style={{ display: 'block' }}>{title}</span><span class="small">{text}</span>
      </button>
    );
  };
  return (
    <section id="host-format" class="section">
      <p class="eyebrow">How your club reads</p>
      <div class="format-grid">
        {opt('shared', 'One book together', 'A book of the month, up next, quizzes and a club leaderboard.')}
        {opt('own', 'Everyone reads their own', 'Silent reading and open shelves: sessions, a reading timer, what everyone is reading and the club\'s reading time.')}
      </div>
      {!view.club.formatSet && <p class="small" style={{ marginTop: 8 }}>{view.book ? 'Your club has a book of the month, so it reads one book together until you choose.' : 'Choose one to set up your club page. You can change it later.'}</p>}
      {confirm && <ConfirmSheet title={confirm === 'own' ? 'Switch to everyone reading their own?' : 'Switch to one book together?'}
        text={confirm === 'own' ? "Members stop seeing the book of the month, quizzes and the club leaderboard. Nothing is deleted: switch back any time." : "Members see your book of the month, quizzes and the leaderboard again. The club's reading time stays in this month's totals."}
        action="Switch" onClose={() => setConfirm(null)} onConfirm={async () => { const f = confirm; setConfirm(null); await act({ type: 'clubsave', fields: { clubFormat: f } }, f === 'own' ? 'Your club reads their own books' : 'Your club reads one book together'); }} />}
      {own && <p class="small" style={{ marginTop: 8 }}>The League stays open to your club: reading and sessions earn Open League points.</p>}
    </section>
  );
}

/** Read your own clubs: the month at a glance and what members are reading. */
function OwnMonth({ view }: { view: HostView }) {
  const t = view.totals, shelf = view.shelf ?? [];
  return (
    <section class="section">
      <p class="eyebrow">This month</p>
      <div class="totals">
        <div class="stat"><b>{t ? (t.minutes >= 120 ? `${Math.round(t.minutes / 6) / 10} h` : `${t.minutes} min`) : '0 min'}</b><span>read</span></div>
        <div class="stat"><b>{t?.finished ?? 0}</b><span>finished</span></div>
        <div class="stat"><b>{t?.reading ?? 0}</b><span>reading</span></div>
      </div>
      {shelf.some((x) => x.title) && (
        <div class="card" style={{ padding: '4px 20px', marginTop: 12 }}>
          {shelf.filter((x) => x.title).map((x) => <div class="shelf-row"><div style={{ minWidth: 0 }}><p class="h3" style={{ fontSize: 16 }}>{x.title}</p><p class="small" style={{ margin: '2px 0 0' }}>{x.name}{x.author ? ' · ' + x.author : ''}</p></div></div>)}
        </div>
      )}
    </section>
  );
}

function Events({ view, busy, act }: Props) {
  const [ev, setEv] = useState<Ev>({ ...blankEvent });
  const [editing, setEditing] = useState<string | null>(null);   // event id, or 'new'
  const today = todayIso();
  useUnsaved(!!editing && (ev.title !== '' || ev.date !== ''));
  const up = (k: keyof Ev) => (e: Event) => setEv({ ...ev, [k]: (e.target as HTMLInputElement).value });
  const close = () => { setEditing(null); setEv({ ...blankEvent }); };
  return (
    <section id="host-events" class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>{isOwnBooks(view.club) ? 'Reading sessions' : 'Events'}</p>{!editing && <button class="btn btn-sm btn-ghost" onClick={() => setEditing('new')}>{isOwnBooks(view.club) ? 'Add a session' : 'Add an event'}</button>}</div>
      {view.events.length ? <div>{view.events.map((e) => (
        <div class={`session ${e.date < today ? 'past' : ''}`}>
          <span class="h3" style={{ fontWeight: 400 }}>{e.title}</span>
          <span class="tag">{formatDate(e.date)}</span>
          <span class="when">{[e.time, e.venue].filter(Boolean).join(' · ')}</span>
          {e.date >= today && <span class="acts">
            <button class="btn btn-sm btn-ghost" disabled={busy} onClick={() => { setEditing(e.id); setEv({ date: e.date, time: e.time, title: e.title, venue: e.venue, details: e.details, link: e.link }); }}>Edit</button>
            <button class="btn btn-sm btn-ghost" disabled={busy} onClick={() => act({ type: 'clubevent', op: 'delete', id: e.id }, 'Event removed')}>Remove</button>
          </span>}
        </div>
      ))}</div> : !editing && <div class="card"><p class="text">{isOwnBooks(view.club) ? 'No sessions yet. Silent reading hours, meets and read-ins you add here show on your members\' Club tab. Sessions added ahead of the day earn Open League points.' : 'No events yet. Meets, read-alongs and socials you add here show on your members\' Club tab. Events added ahead of the day earn Open League points.'}</p></div>}
      {editing && (
        <div class="card" style={{ marginTop: 12 }}>
          <div class="field" style={{ marginTop: 0 }}><label for="et">Title</label><input id="et" class="input" maxLength={80} value={ev.title} placeholder="e.g. December meet" onInput={up('title')} /></div>
          <div class="row" style={{ gap: 12 }}>
            <div class="field" style={{ flex: 1 }}><label for="ed">Date</label><input id="ed" type="date" class="input" min={today} value={ev.date} onInput={up('date')} /></div>
            <div class="field" style={{ flex: 1 }}><label for="eh">Time</label><input id="eh" class="input" maxLength={30} value={ev.time} placeholder="4 PM WAT" onInput={up('time')} /></div>
          </div>
          <div class="field"><label for="ev">Venue or platform (members only)</label><input id="ev" class="input" maxLength={120} value={ev.venue} onInput={up('venue')} /></div>
          <div class="field"><label for="ex">Details (optional)</label><input id="ex" class="input" maxLength={500} value={ev.details} onInput={up('details')} /></div>
          <div class="field"><label for="el">Link (optional)</label><input id="el" class="input" inputMode="url" placeholder="https://" value={ev.link} onInput={up('link')} /></div>
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn btn-sm" disabled={busy || !ev.title.trim() || !ev.date} onClick={async () => {
              const ok = editing === 'new' ? await act({ type: 'clubevent', event: ev }, 'Event added') : await act({ type: 'clubevent', op: 'update', id: editing, event: ev }, 'Event updated');
              if (ok) close();
            }}>{editing === 'new' ? 'Add event' : 'Save event'}</button>
            <button class="btn btn-sm btn-ghost" onClick={close}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Quizzes({ view, busy, act }: Props) {
  const [bank, setBank] = useState<BankSet[] | null>(null);
  const [writing, setWriting] = useState<string | null>(null);   // 'new' or the set name being edited
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [unlock, setUnlock] = useState('25');
  const [shared, setShared] = useState(true);
  const [qs, setQs] = useState<Q[]>([blankQ()]);
  const book = view.book;
  useEffect(() => { if (book) fetchQuizBank(book.title).then(setBank); }, [book?.id, view.quizSets.length]);
  useUnsaved(!!writing && qs.some((q) => q.q.trim()));
  if (!book) return <section class="section"><p class="eyebrow">Quizzes</p><div class="card"><p class="text">Set your book of the month first. Quizzes belong to a book.</p></div></section>;
  const mineNames = new Set(view.quizSets.map((s) => s.set));
  const others = (bank ?? []).filter((s) => !s.id.startsWith(view.club.code + '|') && !mineNames.has(s.set));
  const setQ = (i: number, k: keyof Q, v: string) => setQs(qs.map((q, j) => j === i ? { ...q, [k]: v } : q));
  const valid = name.trim() && qs.every((q) => q.q.trim() && q.a.trim() && q.b.trim() && (q[q.answer.toLowerCase() as 'a'] || '').trim());
  const startEdit = (s: HostView['quizSets'][number]) => {
    setWriting(s.set); setName(s.set); setUnlock(s.unlock); setShared(s.shared);
    setQs(s.items.map((it) => ({ q: it.q, a: it.a, b: it.b, c: it.c, d: it.d, answer: it.answer || 'A', explanation: it.explanation })));
  };
  const close = () => { setWriting(null); setName(''); setQs([blankQ()]); setUnlock('25'); setShared(true); };

  return (
    <section class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Quizzes</p>{!writing && <button class="btn btn-sm btn-ghost" onClick={() => setWriting('new')}>Write a set</button>}</div>
      {view.quizSets.length ? <div class="quiz-list">{view.quizSets.map((s) => (
        <div class="card">
          <p class="h3">{s.set}</p><p class="small" style={{ marginTop: 2 }}>{s.questions} question{s.questions === 1 ? '' : 's'} · unlocks at {s.unlock}%{s.from ? ' · from the shared bank' : s.shared ? ' · shared with other clubs' : ''}</p>
          <div class="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button class="btn btn-sm btn-ghost" onClick={() => setPreview(preview === s.set ? null : s.set)} aria-expanded={preview === s.set}>{preview === s.set ? 'Hide preview' : 'Preview'}</button>
            {!s.from && <button class="btn btn-sm btn-ghost" disabled={busy} onClick={() => startEdit(s)}>Edit</button>}
            <button class="btn btn-sm btn-ghost" disabled={busy} onClick={() => act({ type: 'clubquiz', op: 'delete', set: s.set }, 'Quiz set removed')}>Remove</button>
          </div>
          {preview === s.set && <ol class="q-preview">{s.items.map((it) => (
            <li><p style={{ margin: '0 0 6px' }}>{it.q}</p>{(['a', 'b', 'c', 'd'] as const).filter((k) => it[k]).map((k) => <p class={`small ${it.answer.toLowerCase() === k ? 'q-right' : ''}`} style={{ margin: '2px 0' }}>{k.toUpperCase()}. {it[k]}{it.answer.toLowerCase() === k ? ' ✓' : ''}</p>)}</li>
          ))}</ol>}
        </div>
      ))}</div> : <div class="card"><p class="text">No quizzes for {book.title} yet. Use a ready-made set or write your own. Quizzes unlock as members read, so they never spoil the book.</p></div>}

      {others.length > 0 && !writing && (
        <div style={{ marginTop: 16 }}>
          <p class="small" style={{ marginBottom: 8 }}>Ready-made sets for {book.title}</p>
          <div class="quiz-list">{others.map((s) => (
            <div class="card quiz-card">
              <div style={{ flex: 1, minWidth: 0 }}><p class="h3">{s.set}</p><p class="small" style={{ marginTop: 2 }}>{s.questions} question{s.questions === 1 ? '' : 's'} · by {s.by} · unlocks at {s.unlock}%</p></div>
              <button class="btn btn-sm" disabled={busy} onClick={() => act({ type: 'clubquiz', op: 'use', id: s.id }, `${s.set} added`)}>Use</button>
            </div>
          ))}</div>
        </div>
      )}

      {writing && (
        <div class="card" style={{ marginTop: 16 }}>
          <div class="row" style={{ gap: 12 }}>
            <div class="field" style={{ flex: 2, marginTop: 0 }}><label for="qn">Set name</label><input id="qn" class="input" maxLength={60} value={name} disabled={writing !== 'new'} placeholder="e.g. Chapters 1 to 5" onInput={(e) => setName((e.target as HTMLInputElement).value)} /></div>
            <div class="field" style={{ flex: 1, marginTop: 0 }}><label for="qu">Unlocks at %</label><input id="qu" class="input" type="number" min={0} max={100} value={unlock} onInput={(e) => setUnlock((e.target as HTMLInputElement).value)} /></div>
          </div>
          {qs.map((q, i) => (
            <div class="q-edit">
              <div class="row" style={{ justifyContent: 'space-between' }}><p class="small" style={{ margin: 0 }}>Question {i + 1}</p>{qs.length > 1 && <button class="btn btn-sm btn-ghost" onClick={() => setQs(qs.filter((_, j) => j !== i))}>Remove</button>}</div>
              <input class="input" maxLength={300} value={q.q} placeholder="Question" aria-label={`Question ${i + 1}`} onInput={(e) => setQ(i, 'q', (e.target as HTMLInputElement).value)} />
              {(['a', 'b', 'c', 'd'] as const).map((k) => (
                <label class="q-opt"><input type="radio" name={`ans${i}`} checked={q.answer === k.toUpperCase()} onChange={() => setQ(i, 'answer', k.toUpperCase())} aria-label={`Option ${k.toUpperCase()} is correct`} />
                  <input class="input" maxLength={150} value={q[k]} placeholder={`Option ${k.toUpperCase()}${k > 'b' ? ' (optional)' : ''}`} aria-label={`Option ${k.toUpperCase()}`} onInput={(e) => setQ(i, k, (e.target as HTMLInputElement).value)} /></label>
              ))}
              <input class="input" maxLength={300} value={q.explanation} placeholder="Why it's right (optional)" aria-label="Explanation" onInput={(e) => setQ(i, 'explanation', (e.target as HTMLInputElement).value)} />
            </div>
          ))}
          <p class="small" style={{ marginTop: 8 }}>Tick the circle beside the correct option.</p>
          {qs.length < 15 && <button class="btn btn-sm btn-ghost" style={{ marginTop: 8 }} onClick={() => setQs([...qs, blankQ()])}>Add a question</button>}
          <label class="row small" style={{ gap: 8, marginTop: 16, minHeight: 44 }}><input type="checkbox" checked={shared} style={{ width: 20, height: 20 }} onChange={(e) => setShared((e.target as HTMLInputElement).checked)} /> Share this set with other clubs reading {book.title}</label>
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn btn-sm" disabled={busy || !valid} onClick={async () => {
              const body = { type: 'clubquiz', set: name, unlock: Number(unlock) || 0, shared, questions: qs, ...(writing !== 'new' ? { op: 'update' } : {}) };
              if (await act(body, writing === 'new' ? 'Quiz set added' : 'Quiz set updated')) close();
            }}>{writing === 'new' ? 'Save set' : 'Save changes'}</button>
            <button class="btn btn-sm btn-ghost" onClick={close}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Members({ view, busy, act, setToast }: Props & { setToast: (t: string) => void }) {
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const list = [...view.members].sort((a, b) => (b.progress ?? -1) - (a.progress ?? -1));
  const dupes = new Set(list.map((m) => m.name).filter((n, i, all) => all.indexOf(n) !== i));
  return (
    <section class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Members</p><span class="small">{view.members.length} on the app</span></div>
      {list.length ? <div class="card" style={{ padding: '4px 20px' }}>{list.map((m) => (
        <div class="member-row">
          <span style={{ minWidth: 0 }}><span class="h3" style={{ fontWeight: 400, display: 'block' }}>{m.name}</span>
            {dupes.has(m.name) && m.joined ? <span class="small">Joined {formatDate(new Date(m.joined).toISOString().slice(0, 10))}</span> : null}</span>
          <span class="row" style={{ gap: 8, flex: 'none' }}>
            {isOwnBooks(view.club) ? <span class="small">{(view.shelf ?? []).find((y) => y.id === m.id)?.active ? 'Read this month' : 'Not yet this month'}</span>
              : view.book ? (m.progress === null ? <span class="small">Not started</span> : <span class="member-prog"><Progress value={m.progress} /><span class="small">{pct(m.progress)}</span></span>) : null}
            <button class="btn btn-sm btn-ghost" aria-label={`Remove ${m.name}`} disabled={busy} onClick={() => setRemoving({ id: m.id, name: m.name })}>×</button>
          </span>
        </div>
      ))}</div> : <div class="card"><p class="text">No members yet. Share your members' link in your club's group chat.</p></div>}
      <MemberEmails view={view} setToast={setToast} />
      {!isOwnBooks(view.club) && view.book && <p class="small" style={{ marginTop: 8 }}>Progress on {view.book.title}, shared from each member's app in 10% steps.</p>}
      {isOwnBooks(view.club) && <p class="small" style={{ marginTop: 8 }}>Whether each member has read this month. Individual reading time stays private; the club's totals are above.</p>}
      {removing && <ConfirmSheet title={`Remove ${removing.name}?`} text="They leave your club's page and leaderboard. If they still have your link they can join again; reply to your host email if you need a new link." action="Remove"
        onClose={() => setRemoving(null)} onConfirm={async () => { const r = removing; setRemoving(null); await act({ type: 'clubmember', op: 'remove', id: r.id }, `${r.name} removed`); }} />}
    </section>
  );
}

/** Members who added an email when joining (or in Settings): copy them or download a list for the club's own updates.
 *  Nouveau doesn't send club newsletters; hosts use their own email or newsletter tool. */
function MemberEmails({ view, setToast }: { view: HostView; setToast: (t: string) => void }) {
  const n = view.emails ?? 0;
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    try { const l = await hostEmails(); if (!l) setToast("Couldn't load the emails. Try again."); return l; }
    catch { setToast("Couldn't reach Nouveau. Check your connection."); return null; }
    finally { setBusy(false); }
  }
  async function copy() {
    const l = await load(); if (!l) return;
    const text = l.map((x) => x.email).join(', ');
    try { await navigator.clipboard.writeText(text); setToast(`${l.length} email${l.length === 1 ? '' : 's'} copied`); } catch { setToast(text); }
  }
  async function download() {
    const l = await load(); if (!l) return;
    const q = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = ['Name,Email,Joined', ...l.map((x) => [x.name, x.email, x.joined].map(q).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${view.club.name.replace(/[^\w\- ]+/g, '').trim() || 'club'} members.csv`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setToast('Member list downloaded');
  }
  return (
    <div class="card" style={{ marginTop: 12 }}>
      <p class="h3" style={{ margin: 0 }}>Member emails</p>
      <p class="small" style={{ margin: '4px 0 0' }}>{n ? `${n} member${n === 1 ? '' : 's'} added an email for club updates.` : 'No member has added an email yet. Members can add one when they join, or later in Settings.'} Send updates from your own email or newsletter tool; Nouveau doesn't send them.</p>
      {n > 0 && <div class="actions" style={{ justifyContent: 'flex-start' }}>
        <button class="btn btn-sm" disabled={busy} onClick={copy}>Copy emails</button>
        <button class="btn btn-sm btn-ghost" disabled={busy} onClick={download}>Download list (CSV)</button>
      </div>}
    </div>
  );
}

/** Main host only: up to four co-hosts, each with their own code (shown once). Removing one stops that code at once. */
function CoHosts({ view, busy, act }: Props) {
  const [name, setName] = useState('');
  const [shown, setShown] = useState<{ name: string; code: string } | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const list = view.cohosts ?? [];
  useEffect(() => { if (view.newCode && view.newName) setShown({ name: view.newName, code: view.newCode }); }, [view.newCode]);
  const link = shown ? `${location.origin}${location.pathname}#host=${shown.code}` : '';
  return (
    <section class="section">
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Co-hosts</p><span class="small">{list.length} of 4</span></div>
      <p class="small" style={{ marginTop: 0 }}>Co-hosts can use every host tool except adding or removing co-hosts. Each gets their own code.</p>
      {list.length > 0 && <div class="card" style={{ padding: '4px 20px' }}>{list.map((c) => (
        <div class="cohost-row">
          <span style={{ minWidth: 0 }}><span class="h3" style={{ fontWeight: 400, display: 'block' }}>{c.name}</span>{c.added && <span class="small">Added {formatDate(c.added)}</span>}</span>
          <button class="btn btn-sm btn-ghost" aria-label={`Remove co-host ${c.name}`} disabled={busy} onClick={() => setRemoving(c)}>Remove</button>
        </div>
      ))}</div>}
      {shown && (
        <div class="card" style={{ marginTop: 12 }} role="status">
          <p class="h3" style={{ margin: 0 }}>{shown.name}'s host code</p>
          <p class="host-code-show" style={{ font: '500 22px/1.4 Outfit, system-ui, sans-serif', letterSpacing: 2, margin: '8px 0' }}>{shown.code}</p>
          <p class="small" style={{ margin: 0 }}>Share it with {shown.name} privately. It is shown only now; if it's lost, remove {shown.name} and add them again.</p>
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(`Your Nouveau host link for ${view.club.name}: ${link} (host code ${shown.code}). Keep it private.`); } catch { /* shown on screen */ } }}>Copy link and code</button>
            <button class="btn btn-sm btn-ghost" onClick={() => setShown(null)}>Done</button>
          </div>
        </div>
      )}
      {list.length < 4 && (
        <form class="card row" style={{ marginTop: 12, gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}
          onSubmit={async (e) => { e.preventDefault(); const n = name.trim(); if (!n) return; if (await act({ type: 'cohostadd', name: n }, `${n} added as co-host`)) setName(''); }}>
          <div class="field" style={{ margin: 0, flex: '1 1 180px' }}><label for="cohost-name">Co-host's name</label>
            <input id="cohost-name" class="input" maxLength={40} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="First name" /></div>
          <button class="btn btn-sm" disabled={busy || !name.trim()}>Add co-host</button>
        </form>
      )}
      {removing && <ConfirmSheet title={`Remove ${removing.name} as co-host?`} text="Their host code stops working straight away. Other co-hosts aren't affected." action="Remove"
        onClose={() => setRemoving(null)} onConfirm={async () => { const r = removing; setRemoving(null); setShown(null); await act({ type: 'cohostremove', id: r.id }, `${r.name} removed as co-host`); }} />}
    </section>
  );
}

/** Main host only: the latest host actions, with who made them. */
function Recent({ view }: { view: HostView }) {
  const when = (t: number) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <section class="section">
      <p class="eyebrow">Recent changes</p>
      <div class="card" style={{ padding: '4px 20px' }}>{(view.recent ?? []).map((r) => (
        <div class="log-row" style={{ alignItems: 'flex-start' }}>
          <span style={{ minWidth: 0 }}><span class="text" style={{ display: 'block' }}>{r.what}</span><span class="small">{r.by}{r.role === 'Co-host' ? ' (co-host)' : ''} · {when(r.at)}</span></span>
        </div>
      ))}</div>
    </section>
  );
}
