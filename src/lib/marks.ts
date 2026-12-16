// Director marks (council review 7, Level 2; owner approved 16 Dec 2026, Claude Pro route).
//
// A "director" pass over the book of the month decides, sentence by sentence, who is speaking and how it should
// sound. The result is a small marks file: for each sentence, a short fingerprint (a hash, never the text), the
// speaker (narrator or a character id) and an emotion with a strength. No book text and no audio are in it.
//
// On the phone, the marks are matched to the member's own copy by fingerprint, in reading order. A different
// edition simply matches less; below a threshold the marks are switched off and reading falls back to plain
// expressive reading (Level 1). Marks apply only when Expressive reading is on. Nothing leaves the device.
//
// This file has no browser or epub imports so the same code makes the fingerprints in the marking script and
// in the app, and runs in Node tests.

export const MARKS_VERSION = 1;
export const EMOTIONS = ['neutral', 'joy', 'anger', 'sad', 'fear', 'surprise', 'tender', 'tense'] as const;
export type Emotion = typeof EMOTIONS[number];

/** One sentence's mark. h: fingerprint; sp: 'n' (narrator) or a speaker id; em: emotion; st: strength 1 to 3. */
export interface Mark { h: string; sp: string; em?: Emotion; st?: 1 | 2 | 3 }
/** A speaker: id plus an optional voice hint (f, m) and a pitch hint (low, high). No book text. */
export interface Speaker { id: string; label?: string; g?: 'f' | 'm'; p?: 'low' | 'high' }
export interface MarksFile {
  v: number;
  book: { title: string; author: string };
  edition?: string;          // the edition the pass was made on (publisher and year), for the record
  made?: string;             // date of the pass
  speakers: Speaker[];
  marks: Mark[];
}

/* ---------- fingerprints ---------- */

/** Text reduced to what survives between editions and quote styles: lower case, letters and digits only. */
export function normalise(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** 12 hex characters (48 bits): two 32-bit hashes (FNV-1a and a multiplicative hash), truncated. */
export function fingerprint(text: string): string {
  const s = normalise(text);
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a ^= c; a = Math.imul(a, 0x01000193) >>> 0;
    b = (Math.imul(b, 33) + c) >>> 0;
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0').slice(0, 4);
}

/* ---------- checking a marks file ---------- */

const HEX12 = /^[0-9a-f]{12}$/;
const ID = /^[a-z0-9_-]{1,24}$/;

/** Throws if a marks file is malformed or carries anything but marks (Thani: nothing but marks and hashes). */
export function validateMarks(m: any): MarksFile {
  const fail = (why: string) => { throw new Error('marks: ' + why); };
  if (!m || typeof m !== 'object') fail('not an object');
  const allowedTop = new Set(['v', 'book', 'edition', 'made', 'speakers', 'marks']);
  for (const k of Object.keys(m)) if (!allowedTop.has(k)) fail('unexpected field ' + k);
  if (m.v !== MARKS_VERSION) fail('version');
  if (!m.book || typeof m.book.title !== 'string' || typeof m.book.author !== 'string') fail('book');
  if (!Array.isArray(m.speakers) || !Array.isArray(m.marks)) fail('lists');
  const ids = new Set(['n']);
  for (const s of m.speakers) {
    for (const k of Object.keys(s)) if (!['id', 'label', 'g', 'p'].includes(k)) fail('speaker field ' + k);
    if (!ID.test(s.id) || s.id === 'n') fail('speaker id ' + s.id);
    if (s.label !== undefined && (typeof s.label !== 'string' || s.label.length > 40)) fail('speaker label');
    if (s.g !== undefined && s.g !== 'f' && s.g !== 'm') fail('speaker g');
    if (s.p !== undefined && s.p !== 'low' && s.p !== 'high') fail('speaker p');
    ids.add(s.id);
  }
  for (const x of m.marks) {
    for (const k of Object.keys(x)) if (!['h', 'sp', 'em', 'st'].includes(k)) fail('mark field ' + k);
    if (!HEX12.test(x.h)) fail('fingerprint');
    if (!ids.has(x.sp)) fail('unknown speaker ' + x.sp);
    if (x.em !== undefined && !(EMOTIONS as readonly string[]).includes(x.em)) fail('emotion ' + x.em);
    if (x.st !== undefined && ![1, 2, 3].includes(x.st)) fail('strength');
  }
  return m as MarksFile;
}

/* ---------- matching marks to the member's copy ---------- */

export const MIN_COVERAGE = 0.6;   // below this share of matched sentences, the copy is treated as another edition
const WINDOW = 40;                 // how far ahead a match may jump (inserted or removed sentences)

export interface Matched { byIndex: (Mark | undefined)[]; matched: number; coverage: number; on: boolean }

/** Lines the marks up with the member's sentences in reading order. Duplicate sentences ("Yes.") are resolved by
 *  order: each sentence takes the first unused mark with its fingerprint within a short window after the last match. */
export function matchMarks(sentTexts: string[], file: MarksFile): Matched {
  const pos = new Map<string, number[]>();
  file.marks.forEach((m, i) => { const l = pos.get(m.h); if (l) l.push(i); else pos.set(m.h, [i]); });
  const byIndex: (Mark | undefined)[] = new Array(sentTexts.length);
  let last = -1, matched = 0, misses = 0;
  for (let i = 0; i < sentTexts.length; i++) {
    const l = pos.get(fingerprint(sentTexts[i]));
    if (!l) { misses++; continue; }
    // Normally the next mark; after a run of misses allow a wider jump to resynchronise.
    const limit = last + WINDOW + misses;
    const j = l.find((k) => k > last && k <= limit) ?? (last < 0 ? l[0] : undefined);
    if (j === undefined) { misses++; continue; }
    byIndex[i] = file.marks[j]; last = j; matched++; misses = 0;
  }
  const denom = Math.max(1, Math.min(sentTexts.length, file.marks.length));
  const coverage = matched / denom;
  return { byIndex, matched, coverage, on: coverage >= MIN_COVERAGE };
}

/* ---------- how a mark sounds ---------- */

/** Rate and pitch multipliers for an emotion at a strength (1 light, 3 strong). Kept small: phone voices crack
 *  when pushed, and the aim is "less robotic", not acting. */
export function emotionShape(em: Emotion | undefined, st: number | undefined): { rate: number; pitch: number } {
  const k = Math.min(3, Math.max(1, st || 1)) / 3;
  const base: Record<Emotion, [number, number]> = {
    neutral: [0, 0], joy: [0.05, 0.06], anger: [0.07, 0.03], sad: [-0.09, -0.06], fear: [0.08, 0.05],
    surprise: [0.03, 0.08], tender: [-0.06, -0.03], tense: [0.05, 0.02],
  };
  const [r, p] = base[em || 'neutral'] ?? [0, 0];
  return { rate: 1 + r * k, pitch: 1 + p * k };
}

/** Speaker ids in order of how often they speak (the busiest gets the best spare voice). */
export function speakersByFrequency(file: MarksFile): string[] {
  const n = new Map<string, number>();
  for (const m of file.marks) if (m.sp !== 'n') n.set(m.sp, (n.get(m.sp) || 0) + 1);
  return [...n.keys()].sort((a, b) => (n.get(b)! - n.get(a)!) || (a < b ? -1 : 1));
}

/** Pitch offsets used when two speakers must share a voice, so they still sound apart. */
export const SHARE_PITCH = [1, 0.9, 1.12, 0.84, 1.2];
