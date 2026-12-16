import { useEffect, useState } from 'preact/hooks';
import { Cover, Progress } from '../components';
import { Back } from './BookDetail';
import { useBooks } from '../lib/hooks';
import { fmtTime } from '../lib/audio';
import { bookVoices, load, nextSpeed, previewVoice, seek, setDialogueVoice, setExpressive, setSleep, setVoice, skip, toggle, usePlayer } from '../lib/player';
import { getSettings } from '../lib/db';
import { useHasLocalFile } from '../components-sync';

const IconPlay = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" /></svg>;
const IconPause = () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" /></svg>;
const IconBack = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /><text x="12" y="16.5" font-size="6.5" text-anchor="middle" fill="currentColor" font-family="Outfit, sans-serif">15</text></svg>;
const IconFwd = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2l5 4-5 4V7a6 6 0 1 0 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /><text x="12" y="16.5" font-size="6.5" text-anchor="middle" fill="currentColor" font-family="Outfit, sans-serif">30</text></svg>;

export function Listen({ id }: { id: string }) {
  const p = usePlayer();
  const books = useBooks();
  const book = books?.find((b) => b.id === id);
  const hasFile = useHasLocalFile(id);
  const [sheet, setSheet] = useState<'' | 'sleep' | 'chapters' | 'voice'>('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [chosen, setChosen] = useState('');
  const [dlgChosen, setDlgChosen] = useState('');
  useEffect(() => { if (sheet === 'voice') { bookVoices().then(setVoices); getSettings().then((s) => { setChosen(s.ttsVoice || ''); setDlgChosen(s.ttsDialogueVoice || ''); }); } }, [sheet]);
  const [drag, setDrag] = useState<number | null>(null);

  useEffect(() => { if (hasFile) load(id); }, [id, hasFile]);

  if (books === null || hasFile === undefined) return null;
  if (!book) return <div class="page"><Back to={`/book/${id}`} /><p class="text">This book isn't in your library.</p></div>;
  const reading = book.kind === 'epub';
  if (p.book?.id === id && p.error === 'empty') return <div class="page"><Back to={`/book/${id}`} /><p class="text">This book has no text the phone can read aloud. It may be made of images only.</p></div>;
  if (!hasFile) return (
    <div class="page"><Back to={`/book/${id}`} />
      <p class="text">This {reading ? 'book' : "audiobook"}'s file isn't on this device yet. Add it once and you'll carry on from where you stopped.</p>
      <a class="btn btn-sm" href={`#/book/${id}`} style={{ marginTop: 16 }}>Add the file</a>
    </div>
  );
  const here = p.book?.id === id;
  const pos = drag ?? (here ? p.pos : book.audioPos ?? 0);
  const total = here ? p.total : book.duration ?? 0;
  const ch = here && p.chapters.length ? p.chapters[p.chapter] : null;
  const sleepLeft = p.sleepAt ? Math.max(0, Math.round((p.sleepAt - Date.now()) / 60000)) : 0;

  return (
    <div class="page listen">
      <Back to={`/book/${id}`} />
      <div class="listen-cover"><Cover book={book} /></div>
      <h1 class="h2 listen-title">{book.title}</h1>
      <p class="text listen-author">{book.author}</p>
      {ch && <p class="small listen-chapter">{ch.title}</p>}

      <div class="listen-scrub">
        <input type="range" min={0} max={Math.max(1, Math.floor(total))} step={1} value={Math.floor(pos)} aria-label="Position"
          disabled={!here || p.loading}
          onInput={(e) => setDrag(Number((e.target as HTMLInputElement).value))}
          onChange={(e) => { const v = Number((e.target as HTMLInputElement).value); setDrag(null); seek(v); }}
          style={{ '--fill': `${total ? (pos / total) * 100 : 0}%` } as any} />
        <div class="row small" style={{ justifyContent: 'space-between' }}><span>{fmtTime(pos)}</span><span>-{fmtTime(Math.max(0, total - pos))}</span></div>
      </div>

      <div class="listen-controls">
        <button class="icon-btn" aria-label="Back 15 seconds" disabled={!here} onClick={() => skip(-15)}><IconBack /></button>
        <button class="play-btn" aria-label={p.playing && here ? 'Pause' : 'Play'} disabled={!here || p.loading} onClick={toggle}>{p.playing && here ? <IconPause /> : <IconPlay />}</button>
        <button class="icon-btn" aria-label="Forward 30 seconds" disabled={!here} onClick={() => skip(30)}><IconFwd /></button>
      </div>

      <div class="listen-tools">
        <button class="chip" aria-label={`Speed ${p.speed}x, tap to change`} onClick={nextSpeed}>{p.speed}×</button>
        <button class={`chip${p.sleepAt || p.sleepChapter ? ' on' : ''}`} onClick={() => setSheet('sleep')}>
          {p.sleepChapter ? 'Sleep: end of chapter' : p.sleepAt ? `Sleep: ${sleepLeft} min` : 'Sleep timer'}
        </button>
        {here && p.chapters.length > 1 && <button class="chip" onClick={() => setSheet('chapters')}>Chapters</button>}
        {reading && <button class="chip" onClick={() => setSheet('voice')}>Voice</button>}
        {reading && <a class="chip" href={`#/read/${id}`}>Read along</a>}
      </div>
      <div style={{ maxWidth: 420, margin: '26px auto 0' }}><Progress value={total ? pos / total : 0} /></div>
      {reading
        ? <p class="small" style={{ textAlign: 'center', marginTop: 8 }}>Read aloud by your phone's voice{p.voice ? ` (${p.voice})` : ''}. Listening and reading share one bookmark, and it syncs to your other devices. Times are estimates.</p>
        : <p class="small" style={{ textAlign: 'center', marginTop: 8 }}>Your place is saved and syncs to your other devices. Keep listening while you use other apps or lock your phone.</p>}

      {sheet && (
        <div class="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setSheet(''); }}>
          <div class="sheet" role="dialog" aria-modal="true">
            {sheet === 'voice' ? <>
              <p class="h3">Voice</p>
              <div class="row" style={{ justifyContent: 'space-between', marginTop: 10, gap: 12 }}>
                <span class="text">Expressive reading</span>
                <button class="switch" role="switch" aria-checked={p.expressive} aria-label="Expressive reading" onClick={() => setExpressive(!p.expressive)}><span /></button>
              </div>
              <p class="small" style={{ marginTop: 4 }}>{p.expressive
                ? `Dialogue is read in a second voice${p.dialogueVoice ? ` (${p.dialogueVoice})` : ''}, and the pace follows the punctuation. Turn it off for one steady voice.`
                : 'One steady voice for the whole book. Turn it on to hear dialogue in a second voice.'}</p>
              {p.expressive && p.marks === 'on' && <p class="small" style={{ marginTop: 4 }}>Character voices are on for this book: each character keeps their own voice and tone.</p>}
              {p.expressive && p.marks === 'edition' && <p class="small" style={{ marginTop: 4 }}>Your copy is a different edition from the one Nouveau marked, so character voices are off. Dialogue still gets a second voice.</p>}
              {p.expressive && voices.length > 1 && (
                <label class="small" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10 }}>
                  <span>Dialogue voice</span>
                  <select value={dlgChosen} style={{ maxWidth: '60%', font: 'inherit', padding: '6px 8px', borderRadius: 10, border: '1px solid var(--line)', background: '#fff', color: 'var(--navy)' }}
                    onChange={(e) => { const v = (e.target as HTMLSelectElement).value; setDlgChosen(v); setDialogueVoice(v); }}>
                    <option value="">Automatic</option>
                    {voices.map((v) => <option value={v.voiceURI}>{v.name}</option>)}
                  </select>
                </label>
              )}
              <p class="h3" style={{ marginTop: 18, fontSize: '1rem' }}>Narrator</p>
              <p class="small" style={{ marginTop: 4 }}>These are the voices on this device. Better voices are free to download, then come back here. iPhone: Settings › Accessibility › Spoken Content › Voices › English, and pick one marked Enhanced or Premium. Android: search Settings for Text-to-speech, choose Speech Services by Google, and install the voice data for your language.</p>
              <div class="choice-list chapters">
                {voices.length ? voices.map((v, i) => (
                  <div class={`choice-row voice-row${(chosen ? v.voiceURI === chosen : i === 0) ? ' on' : ''}`}>
                    <button class="voice-pick" onClick={() => { setVoice(v.voiceURI); setChosen(v.voiceURI); }}><span>{v.name}</span><span class="small">{v.lang}</span></button>
                    <button class="link" aria-label={`Try ${v.name}`} onClick={() => previewVoice(v.voiceURI, 'Welcome to Nouveau. This is how I sound.')}>Try</button>
                  </div>
                )) : <p class="text">No voices found on this device.</p>}
              </div>
            </> : sheet === 'sleep' ? <>
              <p class="h3">Sleep timer</p>
              <div class="choice-list">
                {[15, 30, 45, 60].map((m) => <button class="choice-row" onClick={() => { setSleep(m); setSheet(''); }}>{m} minutes</button>)}
                {p.chapters.length > 1 && <button class="choice-row" onClick={() => { setSleep('chapter'); setSheet(''); }}>End of this chapter</button>}
                {(p.sleepAt || p.sleepChapter) && <button class="choice-row" onClick={() => { setSleep(0); setSheet(''); }}>Turn off</button>}
              </div>
            </> : <>
              <p class="h3">Chapters</p>
              <div class="choice-list chapters">
                {p.chapters.map((c, i) => (
                  <button class={`choice-row${i === p.chapter ? ' on' : ''}`} onClick={() => { seek(c.start); setSheet(''); }}>
                    <span>{c.title}</span><span class="small">{fmtTime(c.start)}</span>
                  </button>
                ))}
              </div>
            </>}
            <div class="actions"><button class="btn btn-ghost btn-sm" onClick={() => setSheet('')}>Close</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

/** A slim bar above the tabs while an audiobook is loaded and you're elsewhere in the app. */
export function MiniPlayer({ hidden }: { hidden: boolean }) {
  const p = usePlayer();
  const show = !!p.book && !hidden;
  useEffect(() => { document.body.classList.toggle('has-mini', show); }, [show]);
  if (!show || !p.book) return null;
  return (
    <div class="mini-player" role="region" aria-label="Now playing">
      <a class="mini-info" href={`#/listen/${p.book.id}`}>
        <span class="mini-title">{p.book.title}</span>
        <span class="mini-sub">{p.chapters[p.chapter]?.title ?? p.book.author} · {fmtTime(Math.max(0, p.total - p.pos))} left</span>
      </a>
      <button class="mini-btn" aria-label={p.playing ? 'Pause' : 'Play'} onClick={toggle}>{p.playing ? <IconPause /> : <IconPlay />}</button>
    </div>
  );
}
