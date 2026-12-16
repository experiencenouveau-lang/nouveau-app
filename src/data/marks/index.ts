// Director marks bundled with the app (council review 7, Level 2). One JSON file per book, made by
// scripts/director/make-marks.ts and checked by validateMarks. Marks only: fingerprints, speakers, emotions.
// Files load lazily, so a book without marks costs nothing, and nothing is fetched from anywhere else.
import { MarksFile, normalise, validateMarks } from '../../lib/marks';

const files = import.meta.glob<{ default: unknown }>('./*.json');

/** The file name a book's marks go in: normalised title and author, e.g. the-secret-lives-of-baba-segi-s-wives--lola-shoneyin.json */
export const marksSlug = (title: string, author: string) =>
  `${normalise(title).replace(/ /g, '-')}--${normalise(author).replace(/ /g, '-')}`;

export async function marksFor(title: string, author: string): Promise<MarksFile | null> {
  const load = files[`./${marksSlug(title, author)}.json`];
  if (!load) return null;
  try { return validateMarks((await load()).default); } catch { return null; }
}
