// Listen to an EPUB with the phone's own voice (text-to-speech). Nothing leaves the device.
//
// The book is split into sentences. Each sentence keeps its place in the book's pages, so listening and
// reading share one bookmark (the reader's CFI) and the reader can highlight the sentence being spoken.
//
// Lock-screen workaround: browsers can't turn the phone's voice into an audio file, and phones pause a web
// app's code when the screen locks. So instead of speaking one sentence at a time, we hand the speech engine
// a long stretch of sentences in one go (it keeps working through them without our code), and play a silent
// audio track so the phone treats Nouveau as an audio app and shows lock-screen controls.
//
// Expressive reading (council review 7, 15 Dec 2026): dialogue is marked so the player can read it in a second
// voice, and headings, scene breaks and paragraph starts are marked for pacing. Still nothing leaves the device.
import ePub, { Book as EpubBook, EpubCFI } from 'epubjs';
import { getFile } from './db';

export const CPS = 15;              // characters per second at 1x, used to turn text into a timeline
const MAX_CHUNK = 220;              // long sentences are split so no single utterance is too long

/** A piece of a sentence: q is true for dialogue (inside the book's quotation marks). */
export interface Piece { t: string; q: boolean }
export interface Sent {
  text: string; sec: number; at: number; sn: Node; so: number; en: Node; eo: number;
  parts?: Piece[];      // only when the sentence has dialogue in it
  head?: boolean;       // a heading (chapter title and the like)
  para?: boolean;       // first sentence of a paragraph
  scene?: boolean;      // first sentence after a scene break
}
export interface TtsChapter { title: string; start: number }
export interface TtsBook { epub: EpubBook; lang: string; sents: Sent[]; chapters: TtsChapter[]; total: number; secs: { section: any; doc: Document; first: number }[] }

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const BLOCK = /^(p|h[1-6]|li|blockquote|dd|dt|td|th|pre|figcaption|caption|div|section|article|aside|header|footer|body)$/i;
const SKIP = /^(script|style|head|title|rt|rp|sup|noscript)$/i;

/** Sentence boundaries [start, end) in a block of text. */
function sentenceSpans(text: string, lang: string): [number, number][] {
  const out: [number, number][] = [];
  const Seg = (Intl as any).Segmenter;
  if (Seg) {
    for (const s of new Seg(lang, { granularity: 'sentence' }).segment(text)) out.push([s.index, s.index + s.segment.length]);
  } else {
    const re = /[^.!?…]+(?:[.!?…]+["'”’)\]]*\s*|$)/g; let m: RegExpExecArray | null;
    while ((m = re.exec(text)) && m[0]) out.push([m.index, m.index + m[0].length]);
  }
  // Split very long sentences at commas, semicolons or spaces.
  const fine: [number, number][] = [];
  for (let [a, b] of out) {
    while (b - a > MAX_CHUNK) {
      const piece = text.slice(a, a + MAX_CHUNK);
      let cut = Math.max(piece.lastIndexOf(', '), piece.lastIndexOf('; '), piece.lastIndexOf(': '), piece.lastIndexOf(' — '));
      if (cut < MAX_CHUNK * 0.4) cut = piece.lastIndexOf(' ');
      if (cut <= 0) cut = MAX_CHUNK - 1;
      fine.push([a, a + cut + 1]); a += cut + 1;
    }
    fine.push([a, b]);
  }
  return fine;
}

/** Text blocks (paragraphs, headings…) of a chapter, each with the text nodes it is made of. */
interface Block { text: string; nodes: { n: Text; at: number }[]; tag: string; brk: boolean }
function blocks(body: Element): Block[] {
  const res: Block[] = [];
  let brk = false;
  let cur: { el: Element | null; text: string; nodes: { n: Text; at: number }[] } = { el: null, text: '', nodes: [] };
  const flush = () => {
    if (cur.text.trim()) { res.push({ text: cur.text, nodes: cur.nodes, tag: cur.el?.localName || '', brk }); brk = false; }
    cur = { el: null, text: '', nodes: [] };
  };
  const walk = (node: Node) => {
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        let el = c.parentElement; while (el && !BLOCK.test(el.localName)) el = el.parentElement;
        if (el !== cur.el) { flush(); cur.el = el; }
        cur.nodes.push({ n: c as Text, at: cur.text.length }); cur.text += (c as Text).data;
      } else if (c.nodeType === 1) {
        const name = (c as Element).localName;
        if (SKIP.test(name)) continue;
        if (name === 'br') { cur.text += ' '; continue; }
        if (name === 'hr') { flush(); brk = true; continue; }
        walk(c);
      }
    }
  };
  walk(body);
  flush();
  return res;
}

/* ---------- dialogue ---------- */

const LETTER = /[\p{L}\p{N}]/u;
const OPEN_BEFORE = /[\s(\[\u2014\u2013\-\u201C"]/;
const CLOSE_AFTER_PUNCT = /[.,!?;:\u2026\u2014\u2013\-]/;

/** Which quotation marks the book uses for speech: curly double, or curly single (common in British editions). */
export function quoteStyle(texts: string[]): 'double' | 'single' {
  let dbl = 0, sgl = 0;
  for (const t of texts) {
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === '\u201C' || c === '"') dbl++;
      else if (c === '\u2018' && (i === 0 || OPEN_BEFORE.test(t[i - 1])) && i + 1 < t.length && !/\s/.test(t[i + 1])) sgl++;
    }
  }
  return sgl > dbl ? 'single' : 'double';
}

/** Spans [start, end) of a paragraph that are dialogue, quotation marks included. Speech that runs to the end of
 *  the paragraph without a closing mark (the usual style for speech over several paragraphs) counts to the end. */
export function dialogueSpans(text: string, style: 'double' | 'single'): [number, number][] {
  const out: [number, number][] = [];
  let open = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], prev = i ? text[i - 1] : ' ', next = i + 1 < text.length ? text[i + 1] : ' ';
    if (style === 'double') {
      if (open < 0 && (c === '\u201C' || c === '"')) open = i;
      else if (open >= 0 && (c === '\u201D' || c === '"')) { out.push([open, i + 1]); open = -1; }
      continue;
    }
    if (open < 0) {
      if (c === '\u2018' && OPEN_BEFORE.test(prev) && !/\s/.test(next)) open = i;
    } else if (c === '\u2019') {
      if (LETTER.test(prev) && LETTER.test(next)) continue;                       // don't, Segi's
      const rest = text.slice(i + 1).match(/^\s+(\S)/);
      const plural = LETTER.test(prev) && !!rest && /\p{Ll}/u.test(rest[1]);       // the wives' room
      if (!plural || CLOSE_AFTER_PUNCT.test(prev)) { out.push([open, i + 1]); open = -1; }
    }
  }
  if (open >= 0) out.push([open, text.length]);
  return out;
}

/** Splits a sentence [a, b) of a paragraph into narration and dialogue pieces. Undefined when it has no dialogue. */
function piecesOf(text: string, a: number, b: number, spans: [number, number][]): Piece[] | undefined {
  const cuts: { s: number; e: number; q: boolean }[] = [];
  let p = a;
  for (const [x, y] of spans) {
    if (y <= a || x >= b) continue;
    const s = Math.max(a, x), e = Math.min(b, y);
    if (s > p) cuts.push({ s: p, e: s, q: false });
    cuts.push({ s, e, q: true }); p = e;
  }
  if (!cuts.length) return undefined;
  if (p < b) cuts.push({ s: p, e: b, q: false });
  const out: Piece[] = [];
  for (const c of cuts) {
    const t = text.slice(c.s, c.e).replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (!LETTER.test(t)) { if (out.length) out[out.length - 1].t += t; continue; }   // stray marks join the piece before
    if (out.length && out[out.length - 1].q === c.q) out[out.length - 1].t += ' ' + t; else out.push({ t, q: c.q });
  }
  return out.some((x) => x.q) ? out : undefined;
}

function locate(nodes: { n: Text; at: number }[], off: number, end = false): [Node, number] {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const x = nodes[i];
    if (off > x.at || (!end && off === x.at) || i === 0) return [x.n, Math.min(x.n.data.length, Math.max(0, off - x.at))];
  }
  return [nodes[0].n, 0];
}

/** Opens a stored EPUB and splits it into sentences, chapter by chapter. */
export async function openTtsBook(id: string): Promise<TtsBook | null> {
  const data = await getFile(id);
  if (!data) return null;
  const epub = ePub(data);
  await epub.ready;
  const meta: any = await epub.loaded.metadata;
  const nav = await epub.loaded.navigation;
  const lang = String(meta.language || 'en').split(/[_\s]/)[0] || 'en';
  const titleFor = (href: string) => {
    const base = href.split('#')[0];
    const find = (items: any[]): string => {
      for (const it of items) {
        if (String(it.href).split('#')[0].endsWith(base) || base.endsWith(String(it.href).split('#')[0])) return it.label.trim();
        const sub = it.subitems?.length ? find(it.subitems) : '';
        if (sub) return sub;
      }
      return '';
    };
    return find(nav.toc || []);
  };
  const sents: Sent[] = [], chapters: TtsChapter[] = [], secs: TtsBook['secs'] = [];
  let chars = 0;
  const items: any[] = (epub.spine as any).spineItems || [];
  // First pass: load every chapter's paragraphs, so the book's quotation style can be read from the whole book.
  const loaded: { section: any; doc: Document; bl: Block[] }[] = [];
  for (const section of items) {
    if (section.linear === false || section.linear === 'no') continue;
    let doc: Document;
    try {
      const root: any = await section.load(epub.load.bind(epub));     // the page's <html> element
      doc = section.document || root?.ownerDocument || root;
    } catch { continue; }
    const body = (doc as any).body || doc.querySelector('body');
    if (!body) continue;
    loaded.push({ section, doc, bl: blocks(body) });
  }
  const style = quoteStyle(loaded.flatMap((x) => x.bl.map((b) => b.text)));
  for (const { section, doc, bl } of loaded) {
    const first = sents.length;
    let scene = false;
    for (const b of bl) {
      if (b.brk) scene = true;
      if (!LETTER.test(b.text)) { scene = true; continue; }     // "* * *", "⁂" and similar scene breaks
      const head = /^h[1-6]$/i.test(b.tag);
      const spans = head ? [] : dialogueSpans(b.text, style);
      let firstInBlock = true;
      for (const [a, e] of sentenceSpans(b.text, lang)) {
        const text = b.text.slice(a, e).replace(/\s+/g, ' ').trim();
        if (!text || !LETTER.test(text)) continue;
        const [sn, so] = locate(b.nodes, a), [en, eo] = locate(b.nodes, e, true);
        const s: Sent = { text, sec: secs.length, at: chars, sn, so, en, eo };
        const parts = spans.length ? piecesOf(b.text, a, e, spans) : undefined;
        if (parts) s.parts = parts;
        if (head) s.head = true;
        if (firstInBlock) { s.para = true; firstInBlock = false; if (scene && sents.length > first) s.scene = true; scene = false; }
        sents.push(s);
        chars += text.length + 1;
      }
    }
    if (sents.length === first) continue;
    const title = titleFor(section.href) || sents[first].text.slice(0, 60);
    chapters.push({ title, start: sents[first].at / CPS });
    secs.push({ section, doc, first });
  }
  return { epub, lang, sents, chapters, total: chars / CPS, secs };
}

const rangeOf = (tb: TtsBook, s: Sent, collapsed: boolean) => {
  const r = tb.secs[s.sec].doc.createRange();
  r.setStart(s.sn, s.so);
  if (collapsed) r.collapse(true); else r.setEnd(s.en, s.eo);
  return r;
};
/** The place in the book where a sentence starts (shared with the reader as its bookmark). */
export function pointCfi(tb: TtsBook, i: number): string {
  try { const s = tb.sents[i]; return tb.secs[s.sec].section.cfiFromRange(rangeOf(tb, s, true)); } catch { return ''; }
}
/** The whole sentence, for highlighting while reading along. */
export function rangeCfi(tb: TtsBook, i: number): string {
  try { const s = tb.sents[i]; return tb.secs[s.sec].section.cfiFromRange(rangeOf(tb, s, false)); } catch { return ''; }
}

/** The sentence at (or just after) a reader bookmark. */
export function sentenceAtCfi(tb: TtsBook, cfi?: string): number {
  if (!cfi) return -1;
  try {
    const parsed = new (EpubCFI as any)(cfi);
    const idx = parsed.spinePos;
    const k = tb.secs.findIndex((x) => x.section.index === idx);
    if (k < 0) {
      const after = tb.secs.findIndex((x) => x.section.index > idx);
      return after < 0 ? -1 : tb.secs[after].first;
    }
    const sec = tb.secs[k], end = k + 1 < tb.secs.length ? tb.secs[k + 1].first : tb.sents.length;
    let target: Range;
    try { target = parsed.toRange(sec.doc); } catch { return sec.first; }
    if (!target) return sec.first;
    target.collapse(true);
    for (let i = sec.first; i < end; i++) {
      const s = tb.sents[i];
      // first sentence that ends after the bookmark
      if (target.comparePoint(s.en, s.eo) > 0) return i;
    }
    return sec.first;
  } catch { return -1; }
}

/** Index of the sentence at a timeline position (seconds). */
export function sentenceAtTime(tb: TtsBook, pos: number): number {
  const c = pos * CPS; let lo = 0, hi = tb.sents.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tb.sents[m].at <= c) lo = m; else hi = m - 1; }
  return lo;
}

/* ---------- voices ---------- */

export async function getVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!ttsSupported()) return [];
  let v = speechSynthesis.getVoices();
  if (v.length) return v;
  await new Promise<void>((res) => {
    const done = () => { speechSynthesis.removeEventListener('voiceschanged', done); res(); };
    speechSynthesis.addEventListener('voiceschanged', done);
    setTimeout(done, 1500);
  });
  return speechSynthesis.getVoices();
}

/** Voices for a language, best first: premium/enhanced/natural voices, then the device default. */
export function rankVoices(all: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice[] {
  const l = lang.toLowerCase().slice(0, 2);
  const score = (v: SpeechSynthesisVoice) =>
    (/premium/i.test(v.name) ? 6 : 0) + (/enhanced|neural|natural/i.test(v.name) ? 5 : 0) + (/google/i.test(v.name) ? 2 : 0)
    + (v.default ? 1 : 0) + (/-NG$/i.test(v.lang) ? 1 : 0) + (/novelty|eloquence|bells|bubbles|boing|whisper|zarvox|trinoids|cellos|organ|bahh|jester|superstar|wobble|albert|bad news|good news/i.test(v.name) ? -10 : 0);
  return all.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(l)).sort((a, b) => score(b) - score(a));
}

/** A one-second silent WAV, looped while speaking so the phone keeps Nouveau "playing". */
export function silentWavUrl(): string {
  const rate = 8000, n = rate, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
