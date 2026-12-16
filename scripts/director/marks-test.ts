// Unit tests for director marks (review 7, Level 2). Run: node scripts/director/marks-test.ts
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MIN_COVERAGE, emotionShape, fingerprint, matchMarks, normalise, speakersByFrequency, validateMarks } from '../../src/lib/marks.ts';

let pass = 0, fail = 0;
const t = (name: string, ok: boolean) => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); };
const throws = (f: () => void) => { try { f(); return false; } catch { return true; } };

// Invented sentences (not from any book).
const book = Array.from({ length: 200 }, (_, i) => `Sentence number ${i} about the yard and the market, line ${i * 7}.`);
book[50] = '“Yes.”'; book[120] = '“Yes.”';
const file = (texts: string[], sp = (i: number) => (i % 3 ? 'n' : 'a')) => ({
  v: 1, book: { title: 'T', author: 'A' }, speakers: [{ id: 'a', g: 'f' as const }, { id: 'b' }],
  marks: texts.map((x, i) => ({ h: fingerprint(x), sp: sp(i), ...(i % 5 === 0 ? { em: 'joy' as const, st: 2 as const } : {}) })),
});

t('fingerprint is 12 hex', /^[0-9a-f]{12}$/.test(fingerprint('Hello there.')));
t('fingerprint stable across quote styles', fingerprint('“Don’t go,” she said.') === fingerprint("'Don't go,' she said."));
t('fingerprint stable across spacing', fingerprint('A  b\n c.') === fingerprint('A b c'));
t('fingerprint differs for different text', fingerprint('The wives argued.') !== fingerprint('The wives agreed.'));
t('normalise lowercases and strips marks', normalise('“Baba Segi!”') === 'baba segi');
const f = validateMarks(file(book));
const same = matchMarks(book, f);
t('same edition: all matched', same.matched === book.length && same.on);
t('duplicates resolved in order', same.byIndex[50] === f.marks[50] && same.byIndex[120] === f.marks[120]);
const edited = [...book.slice(0, 30), 'An extra sentence in this edition.', ...book.slice(30, 90), ...book.slice(95)];
const ed = matchMarks(edited, f);
t('inserted and removed sentences: stays aligned', ed.on && ed.byIndex[31] === f.marks[30] && ed.byIndex[edited.length - 1] === f.marks[199]);
const other = book.map((s, i) => (i % 2 ? s.replace('yard', 'garden') : s.replace('market', 'shop')));
const oth = matchMarks(other, f);
t(`other edition: coverage below ${MIN_COVERAGE}, marks off`, !oth.on && oth.coverage < MIN_COVERAGE);
t('no marks file sentences beyond the copy', matchMarks(book.slice(0, 10), f).on);
t('reject text field in a mark', throws(() => validateMarks({ ...file(book.slice(0, 2)), marks: [{ h: fingerprint('x'), sp: 'n', text: 'x' }] })));
t('reject extra top-level field', throws(() => validateMarks({ ...file(book.slice(0, 2)), sentences: ['x'] })));
t('reject unknown speaker', throws(() => validateMarks({ ...file(book.slice(0, 2)), marks: [{ h: fingerprint('x'), sp: 'zz' }] })));
t('reject bad fingerprint', throws(() => validateMarks({ ...file(book.slice(0, 2)), marks: [{ h: 'Hello world!', sp: 'n' }] })));
t('reject long label', throws(() => validateMarks({ ...file(book.slice(0, 2)), speakers: [{ id: 'a', label: 'x'.repeat(41) }] })));
t('emotion neutral is flat', JSON.stringify(emotionShape('neutral', 3)) === JSON.stringify({ rate: 1, pitch: 1 }));
t('sad is slower and lower', emotionShape('sad', 3).rate < 1 && emotionShape('sad', 3).pitch < 1);
t('strength scales', emotionShape('anger', 3).rate > emotionShape('anger', 1).rate);
t('speakers by frequency', speakersByFrequency(validateMarks(file(book, (i) => (i < 10 ? 'b' : i < 15 ? 'a' : 'n'))))[0] === 'b');

// make-marks: worksheet in, marks out, no text.
const dir = mkdtempSync(join(tmpdir(), 'marks-'));
const ws = { book: { title: 'T', author: 'A' }, edition: 'Test 2026', speakers: [{ id: 'a', label: 'Character A', g: 'f' }],
  rows: book.map((text, i) => ({ i, text, sp: i % 4 ? 'n' : 'a', em: i % 6 ? 'neutral' : 'tense', st: 2 })) };
writeFileSync(join(dir, 'ws.json'), JSON.stringify(ws));
execFileSync(process.execPath, [new URL('./make-marks.ts', import.meta.url).pathname, join(dir, 'ws.json'), join(dir, 'out.json')]);
const out = readFileSync(join(dir, 'out.json'), 'utf8');
t('make-marks output validates', !throws(() => validateMarks(JSON.parse(out))));
t('make-marks output has no sentence text', !book.some((s) => out.includes(s)) && !out.includes('yard'));
t('make-marks round trip matches the copy', matchMarks(book, JSON.parse(out)).on);
const bad = { ...ws, speakers: [{ id: 'a', label: book[3] }] };
writeFileSync(join(dir, 'bad.json'), JSON.stringify(bad));
t('make-marks refuses a sentence as a label', throws(() => execFileSync(process.execPath, [new URL('./make-marks.ts', import.meta.url).pathname, join(dir, 'bad.json'), join(dir, 'bad-out.json')], { stdio: 'pipe' })));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
