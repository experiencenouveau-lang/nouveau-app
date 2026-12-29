import { useEffect, useRef, useState } from 'preact/hooks';
import ePub, { Book as EpubBook, EpubCFI, Rendition, NavItem } from 'epubjs';
import { toggle as toggleListen, usePlayer } from '../lib/player';
import { ttsSupported } from '../lib/tts';
import { IconHeadphones } from '../lib/icons';
import { Book, Settings, addReadingSeconds, getBook, getFile, getLocations, getSettings, patchBook, putLocations, saveSettings } from '../lib/db';
import { go } from '../lib/router';
import { IconBack, IconClose, IconToc, IconType } from '../lib/icons';
import { Sheet } from '../components';
import { timerRunning } from './Timer';
import { trackEvent } from '../lib/track';

const THEMES = {
  light: { bg: '#FFFFFF', fg: '#1F2440', ui: '#28326F', line: '#E4E6EF' },
  sepia: { bg: '#F6EFE3', fg: '#3B3326', ui: '#3B3326', line: '#E3D8C4' },
  dark:  { bg: '#141A3D', fg: '#D9DCEB', ui: '#D9DCEB', line: '#2A3263' },
} as const;

const IDLE_LIMIT = 5 * 60 * 1000; // stop counting reading time after 5 idle minutes

export function Reader({ id }: { id: string }) {
  const viewRef = useRef<HTMLDivElement>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const epubRef = useRef<EpubBook | null>(null);
  const lastActive = useRef(Date.now());

  const [book, setBook] = useState<Book | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [toc, setToc] = useState<NavItem[]>([]);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<'toc' | 'type' | null>(null);
  const [progress, setProgress] = useState(0);
  const [chapter, setChapter] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [locReady, setLocReady] = useState(false);
  const [pageInfo, setPageInfo] = useState('');
  const [hint, setHint] = useState(false);
  const [finished, setFinished] = useState(false);
  const player = usePlayer();
  const listening = player.tts && player.book?.id === id;
  const hl = useRef('');

  // Read along: highlight the sentence being spoken and keep it on screen.
  useEffect(() => {
    const r = renditionRef.current;
    if (!r || status !== 'ready') return;
    if (hl.current) { try { r.annotations.remove(hl.current, 'highlight'); } catch { /* gone */ } hl.current = ''; }
    if (!listening || !player.sentenceCfi) return;
    try { r.annotations.highlight(player.sentenceCfi, {}, undefined, 'tts-hl', { fill: '#F28C38', 'fill-opacity': '0.28', 'mix-blend-mode': 'multiply' }); hl.current = player.sentenceCfi; } catch { /* not in this view */ }
    if (!player.playing || !player.sentencePoint) return;
    try {
      const loc: any = r.currentLocation(), cmp = new (EpubCFI as any)();
      const off = !loc?.start?.cfi || cmp.compare(player.sentencePoint, loc.start.cfi) < 0 || cmp.compare(player.sentencePoint, loc.end.cfi) > 0;
      if (off) r.display(player.sentencePoint);
    } catch { /* ignore */ }
  }, [listening, player.sentenceCfi, player.playing, status]);

  // Open the book.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [b, s] = await Promise.all([getBook(id), getSettings()]);
      if (cancelled) return;
      if (!b || b.kind !== 'epub') { setStatus('missing'); return; }
      const data = await getFile(id);
      if (!data) { setStatus('missing'); return; }
      setBook(b); setSettings(s); setProgress(b.progress); flipOn.current = s.pageFlip !== false;

      try {
        const epub = ePub(data);
        epubRef.current = epub;
        const wide = window.innerWidth >= 1000;
        const rendition = epub.renderTo(viewRef.current!, {
          width: '100%', height: '100%', flow: 'paginated', spread: wide ? 'auto' : 'none', minSpreadWidth: 1000, allowScriptedContent: false,
        });
        renditionRef.current = rendition;

        for (const [name, t] of Object.entries(THEMES)) {
          rendition.themes.register(name, {
            body: { background: `${t.bg} !important`, color: `${t.fg} !important`, 'line-height': '1.65 !important', padding: '0 !important' },
            'p, li, span, div, h1, h2, h3, h4, blockquote': { color: `${t.fg} !important` },
            a: { color: name === 'dark' ? '#9FD3F0 !important' : '#1F6E99 !important' },
            '::selection': { background: 'rgba(68,168,222,0.3)' },
          });
        }
        rendition.themes.select(s.theme);
        rendition.themes.fontSize(`${s.fontSize}%`);

        epub.loaded.navigation.then((nav) => !cancelled && setToc(nav.toc));

        rendition.on('relocated', (loc: any) => {
          const cfi = loc.start.cfi;
          // Until page locations are ready, estimate from the chapter position.
          const spineLen = (epub.spine as any).length || (epub.spine as any).spineItems?.length || 1;
          const d = loc.start.displayed ?? { page: 1, total: 1 };
          const estimate = Math.min(1, (loc.start.index + (d.page - 1) / Math.max(1, d.total)) / spineLen);
          const p = epub.locations.length() ? epub.locations.percentageFromCfi(cfi) : estimate;
          setPageInfo(d.total > 1 ? `Page ${d.page} of ${d.total} in chapter` : '');
          const item = epub.navigation?.get(loc.start.href);
          const label = item?.label?.trim() ?? '';
          setChapter(label);
          setProgress(p);
          const patch: Partial<Book> = { cfi, chapter: label, lastReadAt: Date.now(), progress: p };
          if (loc.atEnd) { patch.progress = 1; patch.finishedAt = Date.now(); setFinished(true); }
          patchBook(id, patch);
        });

        // Taps and swipes inside the book's frame. iPhone Safari does not send click events for
        // taps on plain text inside the frame, so taps are handled from touch events directly.
        let touchX = 0, touchY = 0, touchT = 0, touchHandled = 0;
        const tapAt = (x: number, view: Window | null) => {
          const sel = view?.getSelection?.();
          if (sel && !sel.isCollapsed) return;
          const w = window.innerWidth;
          if (x < w * 0.3) prev(); else if (x > w * 0.7) next(); else setChrome((c) => !c);
        };
        const frameLeft = (view: Window | null) => ((view as any)?.frameElement as HTMLElement | undefined)?.getBoundingClientRect().left ?? 0;
        rendition.on('touchstart', (e: TouchEvent) => { const t = e.changedTouches[0]; touchX = t.clientX; touchY = t.clientY; touchT = Date.now(); });
        rendition.on('touchend', (e: TouchEvent) => {
          const t = e.changedTouches[0];
          const dx = t.clientX - touchX, dy = t.clientY - touchY, dt = Date.now() - touchT;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && dt < 700) { dx < 0 ? next() : prev(); touchHandled = Date.now(); return; }
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 400) {
            const view = (e.view as Window | null) ?? (e.target as any)?.ownerDocument?.defaultView ?? null;
            tapAt(frameLeft(view) + t.clientX, view);
            touchHandled = Date.now();
          }
        });
        rendition.on('click', (e: MouseEvent) => {
          if (Date.now() - touchHandled < 700) return;   // already handled as a tap or swipe
          const view = e.view as Window | null;
          tapAt(frameLeft(view) + e.clientX, view);
        });
        rendition.on('keyup', onKey);

        await rendition.display(b.cfi || undefined);
        if (cancelled) return;
        setStatus('ready');
        trackEvent('reader_opened', b.title.slice(0, 60));
        if (!s.readerHintSeen) setHint(true);

        // Locations give an accurate percentage; generate once, then cache.
        const cached = await getLocations(id);
        if (cached) epub.locations.load(cached);
        else { await epub.locations.generate(1200); putLocations(id, epub.locations.save() as unknown as string); }
        if (cancelled) return;
        setLocReady(true);
        const cur = rendition.currentLocation() as any;
        if (cur?.start?.cfi) setProgress(epub.locations.percentageFromCfi(cur.start.cfi));
      } catch (err) {
        console.error(err);
        if (!cancelled) setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      renditionRef.current?.destroy();
      epubRef.current?.destroy();
    };
  }, [id]);

  // Page turns go through one function so taps, swipes, buttons and keys all get the same page-flip effect.
  const turning = useRef(false);
  const flipOn = useRef(true);
  async function turn(dir: 'next' | 'prev') {
    lastActive.current = Date.now();
    const r = renditionRef.current, el = viewRef.current;
    if (!r || turning.current) return;
    const animate = flipOn.current && el && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate) { dir === 'next' ? await r.next() : await r.prev(); return; }
    turning.current = true;
    try {
      el!.classList.add(`flip-out-${dir}`);
      await new Promise((res) => setTimeout(res, 170));
      dir === 'next' ? await r.next() : await r.prev();
      el!.classList.remove(`flip-out-${dir}`);
      el!.classList.add(`flip-in-${dir}`);
      await new Promise((res) => setTimeout(res, 260));
    } finally {
      el!.classList.remove(`flip-in-${dir}`, `flip-out-${dir}`);
      turning.current = false;
    }
  }
  const next = () => { turn('next'); };
  const prev = () => { turn('prev'); };
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') next();
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') prev();
  }

  useEffect(() => {
    window.addEventListener('keyup', onKey);
    const touch = () => { lastActive.current = Date.now(); };
    window.addEventListener('pointerdown', touch);
    // Count reading time while the reader is visible and in use.
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastActive.current < IDLE_LIMIT && !timerRunning()) addReadingSeconds(15);   // a running reading timer already counts this time
    }, 15000);
    return () => { window.removeEventListener('keyup', onKey); window.removeEventListener('pointerdown', touch); clearInterval(tick); };
  }, []);

  async function updateSettings(patch: Partial<Settings>) {
    if (!settings) return;
    const s = { ...settings, ...patch };
    setSettings(s);
    saveSettings(s);
    const r = renditionRef.current;
    if (!r) return;
    if (patch.theme) r.themes.select(patch.theme);
    if (patch.fontSize) r.themes.fontSize(`${patch.fontSize}%`);
  }

  const theme = THEMES[settings?.theme ?? 'light'];
  const uiStyle = { color: theme.ui };

  return (
    <div class="reader" style={{ background: theme.bg, color: theme.ui }}>
      <header class={`reader-bar top ${chrome ? '' : 'hidden'}`} style={{ background: theme.bg, borderColor: theme.line }}>
        <button class="icon-btn" aria-label="Back" style={uiStyle} onClick={() => (history.length > 1 ? history.back() : go('/'))}><IconBack /></button>
        <div class="reader-title">
          <span>{book?.title ?? ''}</span>
          {chapter && <span class="reader-sub">{chapter}</span>}
        </div>
        {ttsSupported() && <a class="icon-btn" aria-label="Listen to this book" style={uiStyle} href={`#/listen/${id}`}><IconHeadphones /></a>}
        <button class="icon-btn" aria-label="Contents" style={uiStyle} onClick={() => setPanel('toc')} disabled={!toc.length}><IconToc /></button>
        <button class="icon-btn" aria-label="Text settings" style={uiStyle} onClick={() => setPanel('type')}><IconType /></button>
      </header>

      <div class="reader-stage">
        <button class="page-btn prev" aria-label="Previous page (side)" onClick={prev} style={uiStyle}>‹</button>
        <div ref={viewRef} class="reader-view" />
        {status === 'ready' && <>
          <TapZone side="left" onTap={prev} onSwipe={(d) => (d < 0 ? next() : prev())} />
          <TapZone side="right" onTap={next} onSwipe={(d) => (d < 0 ? next() : prev())} />
        </>}
        <button class="page-btn next" aria-label="Next page (side)" onClick={next} style={uiStyle}>›</button>
        {hint && status === 'ready' && (
          <div class="hint" role="dialog" aria-label="How to turn pages">
            <div><b>‹ Back</b><span>Tap here</span></div>
            <div><b>Menu</b><span>Tap the middle to show or hide the bars. Swipe also turns pages.</span>
              <button class="btn btn-sm" onClick={() => { setHint(false); if (settings) { const n = { ...settings, readerHintSeen: true }; setSettings(n); saveSettings(n); } }}>Got it</button></div>
            <div><b>Next ›</b><span>Tap here</span></div>
          </div>
        )}
        {finished && (
          <div class="reader-done" role="dialog" aria-label="Book finished">
            <div class="card">
              <p class="eyebrow">Finished</p>
              <h2 class="h2">You finished {book?.title}</h2>
              <p class="text" style={{ marginTop: 6 }}>It's on your passport now.{book?.catalogueId ? ' The final quiz is open in the Club tab.' : ''}</p>
              <div class="actions" style={{ justifyContent: 'flex-start' }}>
                {book?.catalogueId ? <a class="btn btn-sm" href="#/club">Go to the Club quizzes</a> : <a class="btn btn-sm" href="#/library/mine">Back to my books</a>}
                <button class="btn btn-ghost btn-sm" onClick={() => setFinished(false)}>Keep reading</button>
              </div>
            </div>
          </div>
        )}
        {status !== 'ready' && (
          <div class="reader-msg">
            {status === 'loading' && <p class="small">Opening book…</p>}
            {status === 'missing' && <><p class="text">This book's file isn't on this device yet. Add it once and you'll pick up where you left off.</p><a class="btn btn-sm" href={`#/book/${id}`} style={{ marginTop: 16 }}>Add the file</a></>}
            {status === 'error' && <><p class="text">This EPUB could not be displayed. It may be protected (DRM) or damaged.</p><a class="btn btn-sm" href="#/library/mine" style={{ marginTop: 16 }}>Go to library</a></>}
          </div>
        )}
      </div>

      {listening && (
        <div class="reader-listen" role="region" aria-label="Read aloud">
          <a href={`#/listen/${id}`} style={{ color: '#fff', textDecoration: 'none' }}>{player.playing ? 'Reading aloud' : 'Paused'}</a>
          <button aria-label={player.playing ? 'Pause' : 'Play'} onClick={toggleListen}>
            {player.playing
              ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" /></svg>
              : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" /></svg>}
          </button>
        </div>
      )}

      <footer class={`reader-bar bottom ${chrome ? '' : 'hidden'}`} style={{ background: theme.bg }}>
        <button class="icon-btn turn" aria-label="Previous page" style={uiStyle} onClick={prev}>‹</button>
        <div class="progress" style={{ flex: 1, background: theme.line }}><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        {pageInfo && <span class="reader-pct mobile-hide" style={{ minWidth: 0, whiteSpace: 'nowrap' }}>{pageInfo}</span>}
        <span class="reader-pct" title={locReady ? '' : 'Estimated'}>{`${locReady ? '' : '~'}${Math.round(progress * 100)}%`}</span>
        <button class="icon-btn turn" aria-label="Next page" style={uiStyle} onClick={next}>›</button>
      </footer>

      {panel === 'toc' && (
        <Sheet onClose={() => setPanel(null)} label="Contents">
          <div class="row" style={{ justifyContent: 'space-between' }}>
            <p class="eyebrow" style={{ margin: 0 }}>Contents</p>
            <button class="icon-btn" aria-label="Close" onClick={() => setPanel(null)}><IconClose /></button>
          </div>
          <ul class="list toc">
            {flatten(toc).map(({ item, depth }) => (
              <li style={{ paddingLeft: depth * 16 }}>
                <button style={{ textAlign: 'left', width: '100%', fontWeight: item.label.trim() === chapter ? 500 : 300 }}
                  onClick={() => { renditionRef.current?.display(item.href); setPanel(null); }}>{item.label.trim()}</button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {panel === 'type' && settings && (
        <Sheet onClose={() => setPanel(null)} label="Text settings">
          <div class="row" style={{ justifyContent: 'space-between' }}>
            <p class="eyebrow" style={{ margin: 0 }}>Text</p>
            <button class="icon-btn" aria-label="Close" onClick={() => setPanel(null)}><IconClose /></button>
          </div>
          <div class="row" style={{ justifyContent: 'space-between', marginTop: 20 }}>
            <span class="text">Size</span>
            <div class="row" style={{ gap: 8 }}>
              <button class="btn btn-ghost btn-sm" aria-label="Smaller text" onClick={() => updateSettings({ fontSize: Math.max(70, settings.fontSize - 10) })}>A−</button>
              <span class="small" style={{ minWidth: 44, textAlign: 'center' }}>{settings.fontSize}%</span>
              <button class="btn btn-ghost btn-sm" aria-label="Larger text" onClick={() => updateSettings({ fontSize: Math.min(200, settings.fontSize + 10) })}>A+</button>
            </div>
          </div>
          <div class="row" style={{ justifyContent: 'space-between', marginTop: 20 }}>
            <span class="text">Page-turn effect</span>
            <button class="switch" role="switch" aria-checked={settings.pageFlip !== false} aria-label="Page-turn effect"
              onClick={() => { const on = settings.pageFlip === false; flipOn.current = on; updateSettings({ pageFlip: on }); }}><span /></button>
          </div>
          <p class="text" style={{ marginTop: 24 }}>Page</p>
          <div class="theme-picks">
            {(['light', 'sepia', 'dark'] as const).map((t) => (
              <button aria-pressed={settings.theme === t} onClick={() => updateSettings({ theme: t })}
                style={{ background: THEMES[t].bg, color: THEMES[t].fg }}>{t[0].toUpperCase() + t.slice(1)}</button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function flatten(items: NavItem[], depth = 0): { item: NavItem; depth: number }[] {
  return items.flatMap((item) => [{ item, depth }, ...flatten(item.subitems ?? [], depth + 1)]);
}

/** Transparent tap areas over the left and right page edges. They sit outside the book's frame,
 *  so taps register on every browser, including iPhone Safari. */
function TapZone({ side, onTap, onSwipe }: { side: 'left' | 'right'; onTap: () => void; onSwipe: (dx: number) => void }) {
  let x0 = 0, y0 = 0, t0 = 0;
  return (
    <div class={`tap-zone ${side}`} aria-hidden="true"
      onPointerDown={(e) => { x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); }}
      onPointerUp={(e) => {
        const dx = e.clientX - x0, dy = e.clientY - y0;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) && Date.now() - t0 < 700) onSwipe(dx);
        else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) onTap();
      }} />
  );
}
