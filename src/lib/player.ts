// One audio player for the whole app, so listening carries on while you move around.
// Plays an audiobook's parts back to back, saves the position, counts listening time and drives the lock screen.
import { useEffect, useState } from 'preact/hooks';
import { Book, addReadingSeconds, getBook, getCover, getPart, getSettings, patchBook, saveSettings } from './db';
import { CPS, Sent, TtsBook, getVoices, openTtsBook, pointCfi, rangeCfi, rankVoices, sentenceAtCfi, sentenceAtTime, silentWavUrl, ttsSupported } from './tts';
import { trackEvent } from './track';
import { Mark, SHARE_PITCH, emotionShape, matchMarks, speakersByFrequency } from './marks';
import { marksFor } from '../data/marks';

export interface PlayerState {
  book: Book | null; playing: boolean; pos: number; total: number; speed: number; loading: boolean;
  sleepAt: number | null; sleepChapter: boolean; chapter: number; chapters: { title: string; start: number }[]; error: string;
  tts: boolean; sentenceCfi: string; sentencePoint: string; voice: string;   // EPUB read aloud by the phone's voice
  expressive: boolean; dialogueVoice: string;                                 // expressive reading (council review 7)
  marks: '' | 'on' | 'edition';                                               // director marks (review 7, Level 2): on, or off because the copy is another edition
}
export const SPEEDS = [0.8, 1, 1.15, 1.25, 1.5, 1.75, 2];

const audio = typeof Audio !== 'undefined' ? new Audio() : (null as unknown as HTMLAudioElement);
if (audio) { audio.preload = 'auto'; audio.setAttribute('playsinline', ''); }
let urls: string[] = [], offsets: number[] = [], part = 0, coverUrl = '';
let st: PlayerState = { book: null, playing: false, pos: 0, total: 0, speed: 1, loading: false, sleepAt: null, sleepChapter: false, chapter: 0, chapters: [], error: '', tts: false, sentenceCfi: '', sentencePoint: '', voice: '', expressive: true, dialogueVoice: '', marks: '' };
const subs = new Set<(s: PlayerState) => void>();
const emit = (patch: Partial<PlayerState>) => { st = { ...st, ...patch }; subs.forEach((f) => f(st)); };

/* ---------- read-aloud (EPUB) state ---------- */
let mode: 'audio' | 'tts' = 'audio';
let tb: TtsBook | null = null, idx = 0, gen = 0, silentUrl = '', pausing = false, finishedAll = false;
let voice: SpeechSynthesisVoice | null = null;
let expressive = true, dlgVoice: SpeechSynthesisVoice | null = null, dlgChoice = '';
let marks: (Mark | undefined)[] | null = null, speakerOrder: string[] = [], speakerHint = new Map<string, 'low' | 'high' | undefined>();
let ranked: SpeechSynthesisVoice[] = [];
const MAX_UTTER = 1000;   // expressive reading splits some sentences; the queued stretch never exceeds this many
const posOf = (i: number) => (tb && tb.sents[i] ? tb.sents[i].at / CPS : 0);

const globalPos = () => (mode === 'tts' ? posOf(idx) : (offsets[part] ?? 0) + (audio.currentTime || 0));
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
  if (mode === 'tts') {
    if (!tb) return;
    const progress = finishedAll ? 1 : Math.min(0.999, posOf(idx) / (tb.total || 1));
    const cfi = pointCfi(tb, idx);
    await patchBook(b.id, { ...(cfi ? { cfi } : {}), progress, chapter: st.chapters[st.chapter]?.title, lastReadAt: now, speed: st.speed, ...(finishedAll && !b.finishedAt ? { finishedAt: now } : {}) });
    return;
  }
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
  if (mode === 'tts') {
    if (!tb) return;
    idx = sentenceAtTime(tb, Math.max(0, Math.min(tb.total, pos))); finishedAll = false;
    showSentence();
    if (st.playing) speakFrom(idx);
    save(true);
    return;
  }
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
  if (st.book?.id === id && tb && !st.playing) {
    // Already open but paused: if you've read on since, pick up from the reader's bookmark.
    const b = await getBook(id), i = b?.cfi ? sentenceAtCfi(tb, b.cfi) : -1;
    if (i >= 0 && i !== idx) { idx = i; finishedAll = false; showSentence(); }
    return;
  }
  if (st.book?.id === id && (urls.length || tb)) return;
  await stop();
  const b = await getBook(id);
  if (b?.kind === 'epub' && ttsSupported()) return loadTts(b);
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
  if (mode === 'tts') {
    if (!tb) return;
    if (finishedAll) { idx = 0; finishedAll = false; }
    // The silent track keeps the phone treating Nouveau as an audio app (lock-screen controls, background).
    if (!silentUrl) silentUrl = silentWavUrl();
    audio.loop = true;
    if (audio.src !== silentUrl) audio.src = silentUrl;
    audio.play().catch(() => { /* speech still works without it */ });
    emit({ playing: true }); lastLog = Date.now(); trackEvent('tts_play');
    speakFrom(idx);
    return;
  }
  if (!urls.length) return;
  audio.playbackRate = st.speed;
  try { await audio.play(); emit({ playing: true }); lastLog = Date.now(); trackEvent('audio_play'); }
  catch { emit({ playing: false }); }
}
export function pause() {
  if (mode === 'tts') {
    pausing = true; gen++;
    try { speechSynthesis.cancel(); } catch { /* ignore */ }
    audio.pause(); pausing = false;
  } else audio.pause();
  emit({ playing: false }); save(true);
}
export const toggle = () => (st.playing ? pause() : play());

export function setSpeed(s: number) {
  if (mode === 'tts') { emit({ speed: s }); if (st.playing) speakFrom(idx); save(true); return; }
  audio.playbackRate = s; emit({ speed: s }); save(true);
}
export const nextSpeed = () => setSpeed(SPEEDS[(SPEEDS.indexOf(st.speed) + 1) % SPEEDS.length] ?? 1);

/** Sleep timer: minutes, 'chapter' (end of this chapter) or 0 to cancel. */
export function setSleep(v: number | 'chapter') {
  if (v === 'chapter') emit({ sleepChapter: true, sleepAt: null });
  else emit({ sleepChapter: false, sleepAt: v ? Date.now() + v * 60000 : null });
  if (mode === 'tts' && st.playing) speakFrom(idx);   // the queued stretch is cut to fit the timer
}

export async function stop() {
  if (st.book) await save(true);
  if (mode === 'tts') {
    gen++; try { speechSynthesis.cancel(); } catch { /* ignore */ }
    try { tb?.epub.destroy(); } catch { /* ignore */ }
    tb = null; idx = 0; finishedAll = false; mode = 'audio'; audio.loop = false;
  }
  audio.pause(); audio.removeAttribute('src'); audio.load();
  urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; offsets = []; part = 0;
  emit({ book: null, playing: false, pos: 0, total: 0, sleepAt: null, sleepChapter: false, chapters: [], chapter: 0, tts: false, sentenceCfi: '', sentencePoint: '', voice: '' });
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
    if (mode === 'tts') return;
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
    if (mode === 'tts') return;
    if (part < urls.length - 1) { await setPart(part + 1, 0, true); emit({ playing: true }); }
    else { emit({ playing: false, pos: st.total }); await save(true); trackEvent('audio_finished'); }
  });
  audio.addEventListener('pause', () => {
    if (mode === 'tts') { if (st.playing && !pausing) pause(); return; }   // e.g. a phone call or headphones unplugged
    if (st.playing && !audio.ended) emit({ playing: false });
  });
  audio.addEventListener('play', () => { if (mode !== 'tts') emit({ playing: true }); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { save(true); return; }
    // Back from the lock screen: if the phone stopped the voice, carry on from the last sentence.
    if (mode === 'tts' && st.playing && tb) {
      try { speechSynthesis.resume(); } catch { /* ignore */ }
      setTimeout(() => { if (st.playing && !speechSynthesis.speaking && !speechSynthesis.pending) speakFrom(idx); }, 400);
    }
  });
}

export function usePlayer() {
  const [s, set] = useState(st);
  useEffect(() => { subs.add(set); set(st); return () => { subs.delete(set); }; }, []);
  return s;
}

/* ---------- read-aloud (EPUB) ---------- */

async function loadTts(b: Book) {
  emit({ book: b, loading: true, error: '', tts: true, playing: false });
  mode = 'tts';
  try { tb = await openTtsBook(b.id); } catch { tb = null; }
  if (!tb) { emit({ loading: false, error: 'missing' }); return; }
  if (!tb.sents.length) { emit({ loading: false, error: 'empty' }); return; }
  const [voices, s] = await Promise.all([getVoices(), getSettings()]);
  ranked = rankVoices(voices, tb.lang);
  voice = ranked.find((v) => v.voiceURI === s.ttsVoice) ?? ranked[0] ?? null;
  expressive = s.ttsExpressive !== false; dlgChoice = s.ttsDialogueVoice || '';
  dlgVoice = dialogueVoiceFrom(ranked);
  // Director marks, if Nouveau has made them for this book. Matched to this copy by fingerprint only.
  marks = null; speakerOrder = []; speakerHint = new Map();
  let marksState: PlayerState['marks'] = '';
  try {
    const file = await marksFor(b.title, b.author);
    if (file) {
      const m = matchMarks(tb.sents.map((x) => x.text), file);
      if (m.on) { marks = m.byIndex; speakerOrder = speakersByFrequency(file); file.speakers.forEach((x) => speakerHint.set(x.id, x.p)); marksState = 'on'; }
      else marksState = 'edition';
    }
  } catch { marks = null; }
  let start = sentenceAtCfi(tb, b.cfi);
  if (start < 0) start = b.progress ? sentenceAtTime(tb, b.progress * tb.total) : 0;
  idx = b.finishedAt && b.progress >= 1 ? 0 : start; finishedAll = false;
  coverUrl && URL.revokeObjectURL(coverUrl);
  const cover = b.hasCover ? await getCover(b.id) : undefined;
  coverUrl = cover ? URL.createObjectURL(cover) : '';
  emit({ total: tb.total, chapters: tb.chapters, speed: b.speed || 1, loading: false, voice: voice?.name ?? '', expressive, dialogueVoice: dlgVoice?.name ?? '', marks: marksState });
  showSentence();
  setMediaSession(b);
}

function showSentence() {
  if (!tb) return;
  const pos = posOf(idx);
  emit({ pos, chapter: chapterAt(pos), sentenceCfi: rangeCfi(tb, idx), sentencePoint: pointCfi(tb, idx) });
  if ('mediaSession' in navigator && st.total && navigator.mediaSession.setPositionState) {
    try { navigator.mediaSession.setPositionState({ duration: st.total, position: Math.min(pos, st.total), playbackRate: st.speed }); } catch { /* ignore */ }
  }
}

/** Queues a long stretch of sentences in one go, so the phone can keep reading while our code is paused. */
function speakFrom(i: number) {
  if (!tb) return;
  const g = ++gen, sents = tb.sents;
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  let end = Math.min(sents.length, i + 600);
  if (st.sleepChapter) { const sec = sents[i].sec; let k = i; while (k < end && sents[k].sec === sec) k++; end = Math.max(i + 1, k); }
  if (st.sleepAt) {
    const budget = Math.max(0, (st.sleepAt - Date.now()) / 1000) * CPS * st.speed;
    let c = 0, k = i; while (k < end && c < budget) { c += sents[k].text.length + 1; k++; }
    end = Math.max(i + 1, k);
  }
  // Build the stretch first, so the last utterance (which hands over to the next stretch) is known.
  const queue: { u: SpeechSynthesisUtterance; k: number }[] = [];
  for (let k = i; k < end; k++) {
    const lines = linesFor(sents[k], marks?.[k]);
    if (k > i && queue.length + lines.length > MAX_UTTER) { end = k; break; }
    lines.forEach((l, j) => {
      const u = new SpeechSynthesisUtterance(l.text);
      u.rate = l.rate; u.pitch = l.pitch;
      if (l.voice) { u.voice = l.voice; u.lang = l.voice.lang; } else u.lang = tb!.lang;
      if (j === 0) u.onstart = () => { if (g === gen) onSentence(k); };
      queue.push({ u, k });
    });
  }
  const last = queue[queue.length - 1];
  if (last) {
    last.u.onend = () => { if (g === gen) onStretchEnd(end); };
    last.u.onerror = (e) => { if (g === gen && e.error !== 'interrupted' && e.error !== 'canceled') onStretchEnd(end); };
  }
  for (const q of queue) speechSynthesis.speak(q.u);
}

/** How one sentence is spoken. Plain reading: one line in the chosen voice, exactly as before expressive reading.
 *  Expressive: dialogue in the dialogue voice, headings a little slower with a full stop, exclamations a little
 *  quicker and brighter, trailing-off lines (… or a dash) a little slower. */
export function linesFor(s: Sent, mark?: Mark): { text: string; voice: SpeechSynthesisVoice | null; rate: number; pitch: number }[] {
  const base = st.speed;
  if (!expressive) return [{ text: s.text, voice, rate: base, pitch: 1 }];
  // Director marks (Level 2): who speaks and how. A sentence the marks say is spoken but that has no quotation
  // marks is read whole in the speaker's voice; a sentence marked narrator reads its quotes in the narrator's voice.
  const speaking = !!mark && mark.sp !== 'n';
  const pieces = s.parts ?? [{ t: s.text, q: speaking }];
  const shape = mark ? emotionShape(mark.em, mark.st) : { rate: 1, pitch: 1 };
  const hasQuote = pieces.some((p) => p.q);
  return pieces.map((p) => {
    let text = p.t, rate = base, pitch = 1, v = voice;
    if (s.head) { rate *= 0.9; if (!/[.!?\u2026:]["'\u201D\u2019)\]]*$/.test(text)) text += '.'; }
    if (mark) {
      if (p.q && speaking) { const sv = speakerVoice(mark.sp); v = sv.voice; pitch = sv.pitch; }
      if (p.q || !hasQuote) { rate *= shape.rate; pitch *= shape.pitch; }
    } else if (p.q) { if (dlgVoice) v = dlgVoice; else pitch = 1.1; }
    const tail = text.replace(/["'\u201D\u2019)\]\s]+$/, '');
    if (/!$/.test(tail)) { rate *= 1.07; pitch *= 1.04; }
    else if (/(\u2026|\.\.\.|\u2014|\u2013)$/.test(tail)) rate *= 0.92;
    if (mark) pitch = Math.min(1.3, Math.max(0.78, pitch));   // keep character voices inside what phone voices handle well
    return { text, voice: v, rate: Math.round(rate * 100) / 100, pitch: Math.round(pitch * 100) / 100 };
  });
}

/** A character's voice under director marks: the busiest speaker gets the dialogue voice (the member's choice or
 *  automatic), the next ones the other voices on the device; when voices run out, speakers share with a pitch shift. */
function speakerVoice(sp: string): { voice: SpeechSynthesisVoice | null; pitch: number } {
  const i = Math.max(0, speakerOrder.indexOf(sp));
  const pool: SpeechSynthesisVoice[] = [];
  if (dlgVoice) pool.push(dlgVoice);
  for (const v of ranked) if (v.voiceURI !== voice?.voiceURI && !pool.some((x) => x.voiceURI === v.voiceURI) && v.lang.slice(0, 2) === (voice?.lang ?? tb?.lang ?? 'en').slice(0, 2)) pool.push(v);
  const hint = speakerHint.get(sp), adj = hint === 'low' ? 0.92 : hint === 'high' ? 1.08 : 1;
  if (!pool.length) return { voice, pitch: SHARE_PITCH[(i + 1) % SHARE_PITCH.length] * adj };
  return { voice: pool[i % pool.length], pitch: SHARE_PITCH[Math.floor(i / pool.length) % SHARE_PITCH.length] * adj };
}

/** The voice for dialogue: the member's choice, or the best other voice in the narrator's language. */
function dialogueVoiceFrom(ranked: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const picked = dlgChoice ? ranked.find((v) => v.voiceURI === dlgChoice) : undefined;
  if (picked) return picked;
  const others = ranked.filter((v) => v.voiceURI !== voice?.voiceURI && v.name !== voice?.name);
  const sameLocale = others.find((v) => voice && v.lang.toLowerCase() === voice.lang.toLowerCase());
  return sameLocale ?? others[0] ?? null;
}

function onSentence(k: number) {
  idx = k;
  showSentence();
  if (Date.now() - lastLog >= 15000) { addReadingSeconds(15); lastLog = Date.now(); }
  if (st.sleepAt && Date.now() >= st.sleepAt) { emit({ sleepAt: null }); pause(); return; }
  save();
}

function onStretchEnd(end: number) {
  if (!st.playing || !tb) return;
  if (end >= tb.sents.length) {
    finishedAll = true; idx = tb.sents.length - 1;
    gen++; audio.pause(); emit({ playing: false, pos: st.total }); save(true); trackEvent('tts_finished');
    return;
  }
  if (st.sleepChapter) { idx = end; showSentence(); emit({ sleepChapter: false }); pause(); return; }
  if (st.sleepAt && Date.now() >= st.sleepAt - 20000) { idx = end; showSentence(); emit({ sleepAt: null }); pause(); return; }
  idx = end;
  speakFrom(end);
}

/** Voices for the book being read aloud, best first. */
export async function bookVoices(): Promise<SpeechSynthesisVoice[]> {
  return rankVoices(await getVoices(), tb?.lang || 'en');
}
export async function setVoice(uri: string) {
  const all = await getVoices();
  voice = all.find((v) => v.voiceURI === uri) ?? voice;
  const s = await getSettings(); await saveSettings({ ...s, ttsVoice: uri });
  ranked = rankVoices(all, tb?.lang || 'en');
  if (!dlgChoice || dlgVoice?.voiceURI === voice?.voiceURI) dlgVoice = dialogueVoiceFrom(rankVoices(all, tb?.lang || 'en'));
  emit({ voice: voice?.name ?? '', dialogueVoice: dlgVoice?.name ?? '' });
  if (mode === 'tts' && st.playing) speakFrom(idx);
}
/** Expressive reading on or off (this device only). Off reads exactly as before. */
export async function setExpressive(on: boolean) {
  expressive = on;
  const s = await getSettings(); await saveSettings({ ...s, ttsExpressive: on });
  emit({ expressive: on });
  trackEvent(on ? 'tts_expressive_on' : 'tts_expressive_off');
  if (mode === 'tts' && st.playing) speakFrom(idx);
}
/** The voice for dialogue ('' = automatic). */
export async function setDialogueVoice(uri: string) {
  dlgChoice = uri;
  const s = await getSettings(); await saveSettings({ ...s, ttsDialogueVoice: uri || undefined });
  dlgVoice = dialogueVoiceFrom(rankVoices(await getVoices(), tb?.lang || 'en'));
  emit({ dialogueVoice: dlgVoice?.name ?? '' });
  if (mode === 'tts' && st.playing) speakFrom(idx);
}
/** Says one line in a voice, for trying voices out. */
export function previewVoice(uri: string, text: string) {
  const v = speechSynthesis.getVoices().find((x) => x.voiceURI === uri);
  if (st.playing) pause();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); if (v) { u.voice = v; u.lang = v.lang; }
  speechSynthesis.speak(u);
}

// Test hook (read-only): lets automated tests look at the read-aloud position.
if (typeof window !== 'undefined') (window as any).__nvTts = { get tb() { return tb; }, get idx() { return idx; }, pointCfi, rangeCfi, sentenceAtCfi, linesFor, get marks() { return marks; },
  /** For the director pass only, run locally on the lawful copy: sentence index and text (never published). */
  worksheet() { return tb ? tb.sents.map((s, i) => ({ i, text: s.text, q: !!s.parts?.some((p) => p.q), head: !!s.head })) : []; } };
