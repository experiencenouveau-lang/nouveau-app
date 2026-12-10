// One audio player for the whole app, so listening carries on while you move around.
// Plays an audiobook's parts back to back, saves the position, counts listening time and drives the lock screen.
import { useEffect, useState } from 'preact/hooks';
import { Book, addReadingSeconds, getBook, getCover, getPart, patchBook } from './db';
import { trackEvent } from './track';

export interface PlayerState {
  book: Book | null; playing: boolean; pos: number; total: number; speed: number; loading: boolean;
  sleepAt: number | null; sleepChapter: boolean; chapter: number; chapters: { title: string; start: number }[]; error: string;
}
export const SPEEDS = [0.8, 1, 1.15, 1.25, 1.5, 1.75, 2];

const audio = typeof Audio !== 'undefined' ? new Audio() : (null as unknown as HTMLAudioElement);
if (audio) { audio.preload = 'auto'; audio.setAttribute('playsinline', ''); }
let urls: string[] = [], offsets: number[] = [], part = 0, coverUrl = '';
let st: PlayerState = { book: null, playing: false, pos: 0, total: 0, speed: 1, loading: false, sleepAt: null, sleepChapter: false, chapter: 0, chapters: [], error: '' };
const subs = new Set<(s: PlayerState) => void>();
const emit = (patch: Partial<PlayerState>) => { st = { ...st, ...patch }; subs.forEach((f) => f(st)); };

const globalPos = () => (offsets[part] ?? 0) + (audio.currentTime || 0);
function chapterAt(pos: number) {
  const ch = st.chapters; let i = 0;
  for (let k = 0; k < ch.length; k++) if (ch[k].start <= pos + 0.5) i = k;
  return i;
}
function chaptersFor(b: Book) {
  if (b.chapters?.length) return b.chapters;
  if (b.parts && b.parts.length > 1) {
    let t = 0;
    return b.parts.map((p, i) => { const c = { title: p.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ') || `Part ${i + 1}`, start: t }; t += p.duration; return c; });
  }
  return [];
}

let lastSave = 0, lastLog = Date.now();
async function save(force = false) {
  const b = st.book; if (!b) return;
  const now = Date.now();
  if (!force && now - lastSave < 5000) return;
  lastSave = now;
  const pos = globalPos(), total = st.total || b.duration || 0;
  const progress = total ? Math.min(1, pos / total) : 0;
  await patchBook(b.id, { audioPos: pos, progress, lastReadAt: now, speed: st.speed, ...(progress > 0.995 && !b.finishedAt ? { finishedAt: now } : {}) });
}

async function setPart(i: number, at = 0, autoplay = st.playing) {
  part = Math.max(0, Math.min(urls.length - 1, i));
  if (audio.src !== urls[part]) {
    audio.src = urls[part];
    await new Promise<void>((res) => { const done = () => { audio.removeEventListener('loadedmetadata', done); res(); }; audio.addEventListener('loadedmetadata', done); setTimeout(done, 8000); });
  }
  audio.currentTime = Math.max(0, at);
  audio.playbackRate = st.speed;
  if (autoplay) await audio.play().catch(() => emit({ playing: false }));
}

/** Seeks to a position in the whole book (seconds). */
export async function seek(pos: number) {
  if (!urls.length) return;
  pos = Math.max(0, Math.min(st.total - 0.5, pos));
  let i = offsets.length - 1;
  while (i > 0 && offsets[i] > pos) i--;
  await setPart(i, pos - offsets[i]);
  emit({ pos, chapter: chapterAt(pos) });
  save(true);
}
export const skip = (d: number) => seek(globalPos() + d);

/** Opens an audiobook in the player (does not start playing). */
export async function load(id: string) {
  if (st.book?.id === id && urls.length) return;
  await stop();
  const b = await getBook(id);
  if (!b || b.kind !== 'audio') return;
  emit({ book: b, loading: true, error: '' });
  const n = b.parts?.length || 1;
  const blobs: Blob[] = [];
  for (let i = 0; i < n; i++) { const p = await getPart(id, i); if (!p) { emit({ loading: false, error: 'missing' }); return; } blobs.push(p instanceof Blob ? p : new Blob([p])); }
  urls = blobs.map((x) => URL.createObjectURL(x));
  const durs = b.parts?.map((p) => p.duration) ?? [b.duration || 0];
  offsets = durs.map((_, i) => durs.slice(0, i).reduce((s, d) => s + d, 0));
  const total = durs.reduce((s, d) => s + d, 0) || b.duration || 0;
  const cover = b.hasCover ? await getCover(id) : undefined;
  if (coverUrl) URL.revokeObjectURL(coverUrl);
  coverUrl = cover ? URL.createObjectURL(cover) : '';
  const speed = b.speed || 1;
  emit({ book: b, total, speed, chapters: chaptersFor(b), loading: false, playing: false });
  st.speed = speed;
  await seek(Math.min(b.audioPos || 0, Math.max(0, total - 1)));
  setMediaSession(b);
}

export async function play() {
  if (!urls.length) return;
  audio.playbackRate = st.speed;
  try { await audio.play(); emit({ playing: true }); lastLog = Date.now(); trackEvent('audio_play'); }
  catch { emit({ playing: false }); }
}
export function pause() { audio.pause(); emit({ playing: false }); save(true); }
export const toggle = () => (st.playing ? pause() : play());

export function setSpeed(s: number) { audio.playbackRate = s; emit({ speed: s }); save(true); }
export const nextSpeed = () => setSpeed(SPEEDS[(SPEEDS.indexOf(st.speed) + 1) % SPEEDS.length] ?? 1);

/** Sleep timer: minutes, 'chapter' (end of this chapter) or 0 to cancel. */
export function setSleep(v: number | 'chapter') {
  if (v === 'chapter') emit({ sleepChapter: true, sleepAt: null });
  else emit({ sleepChapter: false, sleepAt: v ? Date.now() + v * 60000 : null });
}

export async function stop() {
  if (st.book) await save(true);
  audio.pause(); audio.removeAttribute('src'); audio.load();
  urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; offsets = []; part = 0;
  emit({ book: null, playing: false, pos: 0, total: 0, sleepAt: null, sleepChapter: false, chapters: [], chapter: 0 });
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}

function setMediaSession(b: Book) {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: b.title, artist: b.author, album: 'Nouveau',
    artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512' }] : [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }],
  });
  const ms = navigator.mediaSession, set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => { try { ms.setActionHandler(a, h); } catch { /* unsupported action */ } };
  set('play', () => play());
  set('pause', () => pause());
  set('seekbackward', (d) => skip(-(d.seekOffset || 15)));
  set('seekforward', (d) => skip(d.seekOffset || 30));
  set('seekto', (d) => { if (d.seekTime != null) seek(d.seekTime + 0); });
  set('previoustrack', () => { const c = st.chapters[Math.max(0, st.chapter - (globalPos() - (st.chapters[st.chapter]?.start ?? 0) < 3 ? 1 : 0))]; seek(c ? c.start : 0); });
  set('nexttrack', () => { const c = st.chapters[st.chapter + 1]; if (c) seek(c.start); });
}

if (audio) {
  audio.addEventListener('timeupdate', () => {
    const pos = globalPos(), chapter = chapterAt(pos);
    if (st.sleepChapter && chapter !== st.chapter) { pause(); emit({ sleepChapter: false }); }
    if (st.sleepAt && Date.now() >= st.sleepAt) { pause(); emit({ sleepAt: null }); }
    emit({ pos, chapter });
    if (st.playing && Date.now() - lastLog >= 15000) { addReadingSeconds(15); lastLog = Date.now(); }
    save();
    if ('mediaSession' in navigator && st.total && navigator.mediaSession.setPositionState) {
      try { navigator.mediaSession.setPositionState({ duration: st.total, position: Math.min(pos, st.total), playbackRate: st.speed }); } catch { /* ignore */ }
    }
  });
  audio.addEventListener('ended', async () => {
    if (part < urls.length - 1) { await setPart(part + 1, 0, true); emit({ playing: true }); }
    else { emit({ playing: false, pos: st.total }); await save(true); trackEvent('audio_finished'); }
  });
  audio.addEventListener('pause', () => { if (st.playing && !audio.ended) emit({ playing: false }); });
  audio.addEventListener('play', () => emit({ playing: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
}

export function usePlayer() {
  const [s, set] = useState(st);
  useEffect(() => { subs.add(set); set(st); return () => { subs.delete(set); }; }, []);
  return s;
}
