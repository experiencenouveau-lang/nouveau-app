// Reading timer: time a reading session with any book (print, Kindle, anything), alone or in a club's session.
// Keeps counting while the phone is locked (it works from timestamps) and survives a reload.
import { useEffect, useState } from 'preact/hooks';
import { addReadingSeconds, patchBook } from '../lib/db';
import { useBooks } from '../lib/hooks';
import { syncClubShelf } from '../lib/clubspace';
import { Cover, Toast } from '../components';
import { Back } from './BookDetail';

interface TimerState { bookId: string; started: number; banked: number; running: boolean; check?: number }
const KEY = 'nv-timer', MAX = 3 * 3600 * 1000;   // a session counts at most 3 hours
const CHECK = 90 * 60 * 1000;                    // every 90 minutes the timer pauses and asks "Still reading?"
/** True while a reading timer is counting (the e-book reader then stops counting, so time isn't logged twice). */
export const timerRunning = () => { const t = load(); return !!t && t.running; };
const load = (): TimerState | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = (t: TimerState | null) => { try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch { /* private mode */ } };
const raw = (t: TimerState) => t.banked + (t.running ? Date.now() - t.started : 0);
const nextCheck = (t: TimerState) => t.check ?? CHECK;
/** Time counted: never past the next "Still reading?" check, so a forgotten timer stops adding minutes there. */
const elapsed = (t: TimerState) => Math.min(MAX, nextCheck(t), raw(t));
const clock = (ms: number) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(x).padStart(2, '0'); };

export function Timer({ bookId }: { bookId?: string }) {
  const books = useBooks();
  const reading = (books ?? []).filter((b) => !b.finishedAt).sort((a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt));
  const [t, setT] = useState<TimerState | null>(load);
  const [pick, setPick] = useState(bookId ?? t?.bookId ?? '');
  const [, tick] = useState(0);
  const [ending, setEnding] = useState(false);
  const [page, setPage] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => { if (!pick && reading[0]) setPick(reading[0].id); }, [books]);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  const set = (n: TimerState | null) => { setT(n); save(n); };
  // A running timer that reaches its check (or the cap) pauses there and asks.
  const due = !!t && t.running && raw(t) >= Math.min(MAX, nextCheck(t));
  useEffect(() => { if (due && t) set({ ...t, banked: Math.min(MAX, nextCheck(t)), running: false }); }, [due]);
  const asking = !!t && !t.running && !ending && t.banked >= Math.min(MAX, nextCheck(t));
  const book = reading.find((b) => b.id === (t?.bookId || pick));
  const ms = t ? elapsed(t) : 0;

  const start = () => set({ bookId: pick, started: Date.now(), banked: 0, running: true });
  const pause = () => t && set({ ...t, banked: elapsed(t), running: false });
  const resume = () => t && set({ ...t, started: Date.now(), running: true, check: t.banked >= nextCheck(t) ? nextCheck(t) + CHECK : nextCheck(t) });
  const finish = async () => {
    if (!t) return;
    const secs = Math.round(elapsed(t) / 1000);
    if (secs >= 30) await addReadingSeconds(secs);
    const n = Number(page);
    if (book && book.kind === 'elsewhere' && book.totalPages && n > 0) {
      const p = Math.min(n, book.totalPages);
      await patchBook(book.id, { currentPage: p, progress: p / book.totalPages, lastReadAt: Date.now(), ...(p >= book.totalPages ? { finishedAt: Date.now() } : {}) });
    } else if (book) await patchBook(book.id, { lastReadAt: Date.now() });
    set(null); setEnding(false); setPage('');
    setToast(secs >= 30 ? `${Math.max(1, Math.round(secs / 60))} minutes logged` : 'Session too short to log');
    void syncClubShelf({ force: true });
  };

  return (
    <div class="timer">
      <Back to="/" />
      <p class="eyebrow">Reading session</p>
      {!t && (
        <>
          <h1 class="h1">What are you reading?</h1>
          {reading.length === 0 && <p class="text">Add a book first (Library, then My books), or time a session without one.</p>}
          <div class="timer-books">
            {reading.map((b) => (
              <button class={`timer-book${pick === b.id ? ' on' : ''}`} onClick={() => setPick(b.id)} aria-pressed={pick === b.id}>
                <div style={{ width: 40, flex: 'none' }}><Cover book={b} /></div>
                <span style={{ minWidth: 0 }}><span class="h3" style={{ display: 'block', fontSize: 16 }}>{b.title}</span><span class="small">{b.author}</span></span>
              </button>
            ))}
            <button class={`timer-book${pick === '' ? ' on' : ''}`} onClick={() => setPick('')} aria-pressed={pick === ''}><span class="h3" style={{ fontSize: 16 }}>No particular book</span></button>
          </div>
          <button class="btn" style={{ marginTop: 24 }} onClick={start}>Start reading</button>
          <p class="small" style={{ marginTop: 12 }}>The timer keeps going if your screen locks. Your minutes count towards your week and, in a club, your club's month.</p>
        </>
      )}
      {t && (
        <>
          <p class="timer-clock" aria-live="off">{clock(ms)}</p>
          <p class="text" style={{ textAlign: 'center' }}>{book ? book.title : 'Reading'}{t.running ? '' : ' · paused'}</p>
          {asking && (
            <div class="card" role="alert" style={{ marginTop: 24 }}>
              <p class="h3">{t.banked >= MAX ? 'That\'s 3 hours of reading' : 'Still reading?'}</p>
              <p class="small" style={{ marginTop: 4 }}>{t.banked >= MAX ? 'A session counts up to 3 hours. Log it, and start a new one if you\'re still going.' : 'The timer paused at ' + clock(t.banked) + '. Time after this only counts if you carry on.'}</p>
              <div class="actions" style={{ justifyContent: 'flex-start' }}>
                {t.banked < MAX && <button class="btn btn-sm" onClick={resume}>Yes, keep going</button>}
                <button class="btn btn-sm btn-ghost" onClick={() => setEnding(true)}>Finish and log</button>
              </div>
            </div>
          )}
          {!ending && !asking && (
            <div class="row" style={{ justifyContent: 'center', gap: 12, marginTop: 24 }}>
              {t.running ? <button class="btn btn-ghost" onClick={pause}>Pause</button> : <button class="btn btn-ghost" onClick={resume}>Resume</button>}
              <button class="btn" onClick={() => { pause(); setEnding(true); }}>Finish</button>
            </div>
          )}
          {ending && (
            <div class="card" style={{ marginTop: 24 }}>
              <p class="h3">{clock(ms)} of reading</p>
              {book?.kind === 'elsewhere' && book.totalPages ? (
                <div class="field"><label for="tp">Page you're on (of {book.totalPages})</label>
                  <input id="tp" class="input" type="number" inputMode="numeric" min={1} max={book.totalPages} placeholder={String(book.currentPage ?? '')} value={page} onInput={(e) => setPage((e.target as HTMLInputElement).value)} /></div>
              ) : null}
              <div class="actions" style={{ justifyContent: 'flex-start' }}>
                <button class="btn btn-sm" onClick={finish}>Log it</button>
                <button class="btn btn-sm btn-ghost" onClick={() => { setEnding(false); resume(); }}>Keep reading</button>
                <button class="btn btn-sm btn-ghost" onClick={() => { set(null); setEnding(false); }}>Discard</button>
              </div>
            </div>
          )}
        </>
      )}
      {toast && <Toast text={toast} onDone={() => { setToast(''); }} />}
    </div>
  );
}
