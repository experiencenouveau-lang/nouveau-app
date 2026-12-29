import { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Book, Shelf, newId, patchBook, upsertBook } from './lib/db';
import { importEpub } from './lib/epub';
import { useCover } from './lib/hooks';
import { go } from './lib/router';
import { IconBook, IconHeadphones, IconUpload } from './lib/icons';
import { AUDIO_ACCEPT } from './lib/audio';
import { FoundBook, searchBooks } from './lib/findbook';
import { SITE_URL, fetchContent, getCachedContent, inIosBrowser, requestLink, verifyCode, saveMember, sampleMember } from './lib/member';
import { STAGING, sendFeedback, testerName, trackEvent } from './lib/track';

export function Cover({ book, title, author, url }: { book?: Book; title?: string; author?: string; url?: string }) {
  const stored = useCover(book);
  const src = url ?? stored;
  const t = title ?? book?.title ?? '';
  const a = author ?? book?.author ?? '';
  return (
    <div class="cover">
      {src ? <img src={src} alt={`Cover of ${t}`} loading="lazy" /> : (
        <div class="cover-blank" aria-label={`Cover of ${t}`}>
          <span class="t">{t}</span>
          <span><span class="a">{a}</span></span>
          <img src="brand/nouveau-icon-white.svg" alt="" />
        </div>
      )}
    </div>
  );
}

export const pct = (p: number) => `${Math.round(p * 100)}%`;

export function Progress({ value }: { value: number }) {
  return (
    <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <span style={{ width: pct(Math.min(1, Math.max(0, value))) }} />
    </div>
  );
}

/** Round progress for the current book on Home (Review 9, item 5): sky blue while reading, orange when finished. */
export function ProgressRing({ value, size = 64 }: { value: number; size?: number }) {
  const v = Math.min(1, Math.max(0, value)), r = (size - 8) / 2, c = 2 * Math.PI * r, done = v >= 1;
  return (
    <div class="ring" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label="Progress" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" stroke-width="6" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={done ? 'var(--orange)' : 'var(--sky)'} stroke-width="6" stroke-linecap="round"
          stroke-dasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span class="ring-num">{pct(v)}</span>
    </div>
  );
}

export function BookTile({ book }: { book: Book }) {
  return (
    <a class="book-tile" href={`#/book/${book.id}`}>
      <Cover book={book} />
      <p class="h3">{book.title}</p>
      <p class="small" style={{ margin: '2px 0 0' }}>{book.author}</p>
      {book.progress > 0 && <Progress value={book.progress} />}
    </a>
  );
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ComponentChildren; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div class="backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={label}>{children}</div>
    </div>
  );
}

export function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 2600); return () => clearTimeout(t); }, [text]);
  return <div class="toast" role="status">{text}</div>;
}

export function FooterIcon() {
  return <div class="footer-icon"><img src="brand/nouveau-icon.svg" alt="Nouveau" /></div>;
}

/* Add a book: import an EPUB, or track a book being read elsewhere. */
export function AddBookSheet({ onClose, shelf = 'personal', catalogueId, presetTitle, presetAuthor, coverUrl, preferElsewhere = false }: {
  onClose: () => void; shelf?: Shelf; catalogueId?: string; presetTitle?: string; presetAuthor?: string; coverUrl?: string; preferElsewhere?: boolean;
}) {
  const [mode, setMode] = useState<'choose' | 'elsewhere'>('choose');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(presetTitle ?? '');
  const [author, setAuthor] = useState(presetAuthor ?? '');
  const [total, setTotal] = useState('');
  const [current, setCurrent] = useState('');
  const [cover, setCover] = useState(coverUrl);

  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    setBusy(true); setError('');
    try {
      const book = await importEpub(f, { shelf, catalogueId });
      trackEvent('book_added', `epub · ${shelf}`);
      onClose();
      go(`/read/${book.id}`);
    } catch (err) {
      console.error(err);
      setError('That file could not be opened. It may be protected (DRM) or not a valid EPUB.');
    } finally { setBusy(false); }
  }

  async function onAudio(e: Event) {
    const files = Array.from((e.target as HTMLInputElement).files ?? []);
    if (!files.length) return;
    setBusy(true); setError('');
    try {
      const { addAudiobook } = await import('./lib/audio');
      const book = await addAudiobook(files, { shelf, catalogueId, title: presetTitle, author: presetAuthor });
      trackEvent('book_added', `audio · ${shelf} · ${files.length}`);
      onClose();
      go(`/listen/${book.id}`);
    } catch (err) {
      console.error(err);
      setError('Those files could not be added. Use MP3, M4A or M4B audiobook files that are not copy-protected (Audible files are protected).');
    } finally { setBusy(false); }
  }

  async function saveElsewhere(e: Event) {
    e.preventDefault();
    const t = Number(total), c = Number(current || 0);
    if (!title.trim() || !t) return;
    const id = newId();
    await upsertBook({
      id, title: title.trim(), author: author.trim() || 'Unknown author', shelf, kind: 'elsewhere', catalogueId, coverUrl: cover,
      totalPages: t, currentPage: Math.min(c, t), progress: Math.min(c, t) / t, addedAt: Date.now(), lastReadAt: c ? Date.now() : undefined, finishedAt: c >= t ? Date.now() : undefined,
    });
    trackEvent('book_added', `elsewhere · ${shelf}`);
    onClose();
    go(`/book/${id}`);
  }

  return (
    <Sheet onClose={onClose} label="Add a book">
      {mode === 'choose' ? (
        <>
          <p class="eyebrow">Add a book</p>
          <h2 class="h2">{presetTitle ? `How are you reading ${presetTitle}?` : 'How are you reading it?'}</h2>
          {preferElsewhere ? <>
          <button class="choice" onClick={() => setMode('elsewhere')}>
            <IconBook />
            <span><span class="h3" style={{ display: 'block' }}>I'm reading it elsewhere</span>
              <span class="text">Paper, Kindle or Apple Books. Log your page and the app tracks your pace against the club.</span></span>
          </button>
          <button class="choice" onClick={() => fileRef.current?.click()} disabled={busy}>
            <IconUpload />
            <span><span class="h3" style={{ display: 'block' }}>{busy ? 'Opening…' : 'Read it here'}</span>
              <span class="text">Import a DRM-free EPUB from your device. It stays on this device.</span></span>
          </button>
          <button class="choice" onClick={() => audioRef.current?.click()} disabled={busy}>
            <IconHeadphones />
            <span><span class="h3" style={{ display: 'block' }}>{busy ? 'Adding…' : 'Listen here'}</span>
              <span class="text">Add an audiobook: one M4B or MP3 file, or several files for one book. It stays on this device.</span></span>
          </button>
          </> : <>
          <button class="choice" onClick={() => fileRef.current?.click()} disabled={busy}>
            <IconUpload />
            <span><span class="h3" style={{ display: 'block' }}>{busy ? 'Opening…' : 'Read it here'}</span>
              <span class="text">Import a DRM-free EPUB from your device. It stays on this device.</span></span>
          </button>
          <button class="choice" onClick={() => setMode('elsewhere')}>
            <IconBook />
            <span><span class="h3" style={{ display: 'block' }}>I'm reading it elsewhere</span>
              <span class="text">Paper, Kindle or Apple Books. Log your page and the app tracks your pace against the club.</span></span>
          </button>

          <button class="choice" onClick={() => audioRef.current?.click()} disabled={busy}>
            <IconHeadphones />
            <span><span class="h3" style={{ display: 'block' }}>{busy ? 'Adding…' : 'Listen here'}</span>
              <span class="text">Add an audiobook: one M4B or MP3 file, or several files for one book. It stays on this device.</span></span>
          </button>
          </>}
          <input ref={fileRef} type="file" accept=".epub,application/epub+zip" hidden onChange={onFile} />
          <input ref={audioRef} type="file" accept={AUDIO_ACCEPT} multiple hidden onChange={onAudio} />
          {error && <p class="text" style={{ marginTop: 14, color: '#B4441A' }}>{error}</p>}
          <div class="actions"><button class="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button></div>
        </>
      ) : (
        <form onSubmit={saveElsewhere}>
          <p class="eyebrow">Reading elsewhere</p>
          <h2 class="h2">Track a book</h2>
          {!presetTitle && <FindBook onPick={(b) => { setTitle(b.title); setAuthor(b.author); if (b.pages) setTotal(String(b.pages)); setCover(b.cover); }} />}
          {cover && !presetTitle && <div class="row" style={{ gap: 10, margin: '4px 0 10px' }}><img src={cover} alt="" width={40} height={60} style={{ borderRadius: 4, objectFit: 'cover' }} /><button type="button" class="small" onClick={() => setCover(undefined)}>Remove cover</button></div>}
          <div class="field"><label for="t">Title</label><input id="t" class="input" value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} required /></div>
          <div class="field"><label for="a">Author</label><input id="a" class="input" value={author} onInput={(e) => setAuthor((e.target as HTMLInputElement).value)} /></div>
          <div class="row" style={{ gap: 12 }}>
            <div class="field" style={{ flex: 1 }}><label for="c">Current page</label><input id="c" class="input" inputMode="numeric" type="number" min="0" value={current} onInput={(e) => setCurrent((e.target as HTMLInputElement).value)} /></div>
            <div class="field" style={{ flex: 1 }}><label for="p">Total pages</label><input id="p" class="input" inputMode="numeric" type="number" min="1" value={total} onInput={(e) => setTotal((e.target as HTMLInputElement).value)} required /></div>
          </div>
          <div class="actions">
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => setMode('choose')}>Back</button>
            <button class="btn btn-sm" type="submit">Add book</button>
          </div>
        </form>
      )}
    </Sheet>
  );
}

/* Update the page for a book read elsewhere. */
export function UpdatePageSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const [page, setPage] = useState(String(book.currentPage ?? 0));
  async function save(e: Event) {
    e.preventDefault();
    const total = book.totalPages ?? 1;
    const p = Math.max(0, Math.min(total, Number(page)));
    await patchBook(book.id, { currentPage: p, progress: p / total, lastReadAt: Date.now(), finishedAt: p >= total ? Date.now() : undefined });
    trackEvent('page_updated', `${Math.round((p / total) * 100)}%`);
    onClose();
  }
  return (
    <Sheet onClose={onClose} label="Update progress">
      <form onSubmit={save}>
        <p class="eyebrow">Update progress</p>
        <h2 class="h2">{book.title}</h2>
        <div class="field"><label for="pg">Page you're on (of {book.totalPages})</label>
          <input id="pg" class="input" type="number" inputMode="numeric" min="0" max={book.totalPages} value={page} onInput={(e) => setPage((e.target as HTMLInputElement).value)} autoFocus /></div>
        <div class="actions">
          <button type="button" class="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
          <button class="btn btn-sm" type="submit">Save</button>
        </div>
      </form>
    </Sheet>
  );
}

/* In-app confirmation (native confirm dialogs are blocked in some hosts). */
export function ConfirmSheet({ title, text, action, onConfirm, onClose }: { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} label={title}>
      <h2 class="h2">{title}</h2>
      <p class="text" style={{ marginTop: 8 }}>{text}</p>
      <div class="actions">
        <button class="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
        <button class="btn btn-sm" style={{ background: '#B4441A' }} onClick={onConfirm}>{action}</button>
      </div>
    </Sheet>
  );
}

/* Ask the sign-up script to email the personal app link. */
export function LinkMembership({ compact = false }: { compact?: boolean }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [codeMsg, setCodeMsg] = useState('');
  /** Correct code: Home, with the short "You're in" moment on top (SignedInToast). */
  function finishLink(firstName?: string) {
    pendingSignedIn = firstName || '';
    window.dispatchEvent(new CustomEvent('nv:signedin', { detail: firstName || '' }));
    location.hash = '#/';
  }
  async function submitCode(e: Event) {
    e.preventDefault();
    if (checking) return;
    setChecking(true); setCodeMsg('');
    try {
      const r = await verifyCode(email, code);
      if (r && typeof r === 'object') {
        trackEvent('member_linked', 'code');
        const { getSettings, saveSettings } = await import('./lib/db');
        const s = await getSettings(); if (!s.onboarded) await saveSettings({ ...s, onboarded: true });
        finishLink(r.firstName);
        return;
      }
      setCodeMsg(r === 'wrong' ? "That code doesn't match. Check the email and try again." : r === 'locked' ? 'Too many wrong codes today, so sign-in for this email is paused for 24 hours to keep your account safe. Email experiencenouveau@gmail.com if you need help.' : 'That code has expired. Request a new email below.');
      if (r !== 'wrong') { setState('idle'); setCode(''); }
    } catch { setCodeMsg("Couldn't reach Nouveau. Check your connection and try again."); }
    setChecking(false);
  }
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (STAGING) return;
    const check = (c: { linkOpen?: boolean } | null | undefined) => { if (c) setOpen(c.linkOpen !== false); };
    getCachedContent().then(check);
    fetchContent().then(check).catch(() => {});
  }, []);
  async function submit(e: Event) {
    e.preventDefault();
    setState('sending');
    if (STAGING) {
      // Testing copy: the sign-up script isn't connected, so link a simulated member named after the tester.
      await saveMember({ ...sampleMember(), firstName: testerName || 'Tester', city: '', pioneer: false });
      trackEvent('member_linked', 'simulated');
      const { getSettings, saveSettings } = await import('./lib/db');
      const s = await getSettings(); if (!s.onboarded) await saveSettings({ ...s, onboarded: true });
      finishLink(testerName || 'Tester');
      return;
    }
    try { await requestLink(email); setState('sent'); } catch { setState('error'); }
  }
  if (!open) return (
    <div class="notice" style={{ marginTop: compact ? 0 : 16 }}>
      <p class="h3">Opening soon</p>
      <p class="text" style={{ marginTop: 4 }}>Linking your membership opens shortly. Until then, read as a guest: your books and progress stay on this phone and carry over when you link.</p>
    </div>
  );
  if (state === 'sent') return (
    <form class="notice" onSubmit={submitCode}>
      <p class="h3">Check your inbox</p>
      <p class="text" style={{ marginTop: 4 }}>If {email} is signed up with Nouveau, we've emailed you a 6-digit code. Enter it here.</p>
      <div class="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <input id="link-code" class="input code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" aria-label="6-digit code"
          value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
        <button class="btn" type="submit" disabled={checking || code.replace(/\D/g, '').length !== 6}>{checking ? 'Checking…' : 'Link'}</button>
      </div>
      {codeMsg && <p class="text" role="status" style={{ marginTop: 10, color: '#B4441A' }}>{codeMsg}</p>}
      <button type="button" class="small link" style={{ marginTop: 12 }} onClick={() => { setState('idle'); setCode(''); setCodeMsg(''); }}>Use a different email</button>
    </form>
  );
  return (
    <form onSubmit={submit}>
      <div class="field" style={{ marginTop: compact ? 0 : 16 }}>
        <label for="link-email">The email you signed up with</label>
        <div class="row" style={{ gap: 8, alignItems: 'stretch', flexWrap: 'wrap' }}>
          <input id="link-email" class="input" style={{ flex: '1 1 220px' }} type="email" required autoComplete="email" placeholder="you@example.com"
            value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
          <button class="btn" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Email my code'}</button>
        </div>
      </div>
      {!STAGING && inIosBrowser() && <p class="small" style={{ marginTop: 10 }}>Using Nouveau from your home screen? Open it from there and link inside it: the home-screen app keeps its own data.</p>}
      {STAGING && <p class="small" style={{ marginTop: 10 }}>Testing copy: no email is sent. Your membership is linked straight away with your tester name, the way the real link would bring in your sign-up name.</p>}
      {state === 'error' && <p class="text" style={{ marginTop: 10, color: '#B4441A' }}>Couldn't reach Nouveau right now. Check your connection and try again.</p>}
      <p class="small" style={{ marginTop: 12 }}>Not a member yet? <a class="link" href={`${SITE_URL}/#join`} target="_blank" rel="noopener">Join on the website</a></p>
    </form>
  );
}

/* Testing copy only: feedback button and panel. */
export function FeedbackWidget({ raised = true }: { raised?: boolean }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState('');
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  if (!STAGING) return null;
  async function send() {
    if (!rating && !msg.trim()) { setNote('Add a rating or a few words first.'); return; }
    const ok = await sendFeedback(rating, msg.trim());
    setNote(ok ? 'Thank you, sent.' : "Couldn't send. Check your connection and try again.");
    if (ok) { setMsg(''); setRating(''); }
  }
  return (
    <>
      <button class={`fbk-btn ${raised ? 'raised' : ''}`} onClick={() => { setOpen(!open); setNote(''); }}>Feedback</button>
      {open && (
        <div class={`fbk-panel ${raised ? 'raised' : ''}`} role="dialog" aria-label="Send feedback">
          <p class="h3">How is the app working for you?</p>
          <p class="text" style={{ marginTop: 4, fontSize: 14 }}>What confused you, what broke, what you liked, or what you expected to find.</p>
          <div class="fbk-rate" role="group" aria-label="Rating from 1 to 5">
            {['1', '2', '3', '4', '5'].map((r) => <button aria-pressed={rating === r} onClick={() => setRating(r)}>{r}</button>)}
          </div>
          <textarea class="input" rows={4} aria-label="Your feedback" placeholder="Tell us what happened" value={msg} onInput={(e) => setMsg((e.target as HTMLTextAreaElement).value)} />
          <div class="actions" style={{ marginTop: 12 }}>
            <button class="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Close</button>
            <button class="btn btn-sm" onClick={send}>Send</button>
          </div>
          {note && <p class="small" role="status" style={{ marginTop: 10 }}>{note}</p>}
        </div>
      )}
    </>
  );
}

/* Edit a book tracked by page: fix the title, author or page count. */
export function EditBookSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [total, setTotal] = useState(String(book.totalPages ?? ''));
  const [current, setCurrent] = useState(String(book.currentPage ?? 0));
  async function save(e: Event) {
    e.preventDefault();
    if (book.kind !== 'elsewhere') {        // EPUBs and audiobooks: only the name and author
      await patchBook(book.id, { title: title.trim() || book.title, author: author.trim() || book.author });
      onClose(); return;
    }
    const t = Math.max(1, Number(total) || 1), c = Math.max(0, Math.min(t, Number(current) || 0));
    await patchBook(book.id, { title: title.trim() || book.title, author: author.trim() || book.author, totalPages: t, currentPage: c, progress: c / t, finishedAt: c >= t ? (book.finishedAt ?? Date.now()) : undefined });
    onClose();
  }
  return (
    <Sheet onClose={onClose} label="Edit book">
      <form onSubmit={save}>
        <p class="eyebrow">Edit book</p>
        <div class="field"><label for="et">Title</label><input id="et" class="input" value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} required /></div>
        <div class="field"><label for="ea">Author</label><input id="ea" class="input" value={author} onInput={(e) => setAuthor((e.target as HTMLInputElement).value)} /></div>
        {book.kind === 'elsewhere' && <div class="row" style={{ gap: 12 }}>
          <div class="field" style={{ flex: 1 }}><label for="ec">Current page</label><input id="ec" class="input" type="number" inputMode="numeric" min="0" value={current} onInput={(e) => setCurrent((e.target as HTMLInputElement).value)} /></div>
          <div class="field" style={{ flex: 1 }}><label for="ep">Total pages</label><input id="ep" class="input" type="number" inputMode="numeric" min="1" value={total} onInput={(e) => setTotal((e.target as HTMLInputElement).value)} required /></div>
        </div>}
        <div class="actions">
          <button type="button" class="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
          <button class="btn btn-sm" type="submit">Save</button>
        </div>
      </form>
    </Sheet>
  );
}

let pendingSignedIn: string | null = null;
/** "You're in, [name]": shown for about a second after a member links with a code. Mounted once in App, because linking swaps the screen underneath. */
export function SignedInToast() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const on = (e: Event) => {
      let reduce = false;
      try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* old browser */ }
      pendingSignedIn = null;
      setName(String((e as CustomEvent).detail ?? ''));
      clearTimeout(t); t = setTimeout(() => setName(null), reduce ? 1200 : 1600);
    };
    window.addEventListener('nv:signedin', on);
    if (pendingSignedIn !== null) on(new CustomEvent('nv:signedin', { detail: pendingSignedIn }));
    return () => { window.removeEventListener('nv:signedin', on); clearTimeout(t); };
  }, []);
  if (name === null) return null;
  return (
    <div class="signed-in" role="status" aria-live="polite">
      <svg class="done-ring" viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
        <circle cx="24" cy="24" r="20" fill="none" stroke="var(--line)" stroke-width="4" />
        <circle class="done-ring-arc" cx="24" cy="24" r="20" fill="none" stroke="var(--sky)" stroke-width="4" stroke-linecap="round" transform="rotate(-90 24 24)" />
        <path class="done-ring-tick" d="M16 24.5l5.5 5.5L32 19" fill="none" stroke="var(--sky)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <p class="h3">You're in{name ? `, ${name}` : ''}</p>
    </div>
  );
}

/** Search Open Library and fill in the Track a book form. Pages differ by edition, so they stay editable. */
function FindBook({ onPick }: { onPick: (b: FoundBook) => void }) {
  const [q, setQ] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'none' | 'offline'>('idle');
  const [found, setFound] = useState<FoundBook[]>([]);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => {
    if (q.trim().length < 3) { setFound([]); setState('idle'); return; }
    const t = setTimeout(async () => {
      ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c;
      setState('busy');
      try { const r = await searchBooks(q, c.signal); if (c.signal.aborted) return; setFound(r); setState(r.length ? 'idle' : 'none'); }
      catch (e) { if (!c.signal.aborted) { setFound([]); setState('offline'); } }
    }, 450);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div class="field">
      <label for="findbook">Find the book (optional)</label>
      <input id="findbook" class="input" type="search" placeholder="Title or author" autoComplete="off" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      <p class="small" aria-live="polite" style={{ margin: '6px 0 0' }}>
        {state === 'busy' ? 'Searching…' : state === 'none' ? 'No match. Type the details below.' : state === 'offline' ? "Couldn't search right now. Type the details below." : 'Searches Open Library. Or type the details below.'}
      </p>
      {found.length > 0 && <ul class="found-list">{found.map((b) => (
        <li><button type="button" class="found" onClick={() => { onPick(b); setFound([]); setQ(''); }}>
          {b.cover ? <img src={b.cover} alt="" width={32} height={48} loading="lazy" /> : <span class="found-nocover" aria-hidden="true" />}
          <span style={{ minWidth: 0 }}><span class="h3" style={{ display: 'block' }}>{b.title}</span>
            <span class="small">{[b.author, b.year, b.pages ? `${b.pages} pages` : ''].filter(Boolean).join(' · ')}</span></span>
        </button></li>
      ))}</ul>}
    </div>
  );
}
