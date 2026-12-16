// Turns the director pass's annotated worksheet into a marks file (council review 7, Level 2).
//
//   node make-marks.ts <worksheet.json> <out.json>
//
// The worksheet holds the book's sentences (from the app's own splitter, window.__nvTts.worksheet() on the
// lawful copy) with the pass's speaker and emotion for each. It stays on the machine doing the pass and is
// deleted afterwards with the EPUB. The output holds fingerprints, speaker ids and emotions only, and is
// checked by validateMarks, which rejects any other field. Output goes to src/data/marks/<slug>.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { MARKS_VERSION, fingerprint, validateMarks, type MarksFile } from '../../src/lib/marks.ts';

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) { console.error('usage: node make-marks.ts <worksheet.json> <out.json>'); process.exit(2); }
const w = JSON.parse(readFileSync(inPath, 'utf8'));
const file: MarksFile = {
  v: MARKS_VERSION,
  book: { title: w.book.title, author: w.book.author },
  edition: w.edition,
  made: new Date().toISOString().slice(0, 10),
  speakers: (w.speakers || []).map((s: any) => ({ id: s.id, ...(s.label ? { label: s.label } : {}), ...(s.g ? { g: s.g } : {}), ...(s.p ? { p: s.p } : {}) })),
  marks: w.rows.map((r: any) => ({
    h: fingerprint(r.text), sp: r.sp || 'n',
    ...(r.em && r.em !== 'neutral' ? { em: r.em } : {}), ...(r.st && r.em && r.em !== 'neutral' ? { st: r.st } : {}),
  })),
};
validateMarks(file);
// Belt and braces: no string in the output may be a sentence of the book.
const texts = new Set(w.rows.map((r: any) => String(r.text).trim()).filter((t: string) => t.length > 12));
const strings: string[] = [];
JSON.stringify(file, (_k, v) => { if (typeof v === 'string') strings.push(v); return v; });
const leak = strings.find((s) => texts.has(s.trim()));
if (leak) { console.error('refusing: output contains book text'); process.exit(1); }
writeFileSync(outPath, JSON.stringify(file));
console.log(`marks: ${file.marks.length} sentences, ${file.speakers.length} speakers -> ${outPath}`);
