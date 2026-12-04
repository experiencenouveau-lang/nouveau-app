// Club catalogue. Bundled with the app for the offline build; later this
// can be fetched from the same Settings sheet that feeds the website.
export interface Session { date: string; label: string; time?: string }
export interface CatalogueBook {
  id: string;
  shelf: 'nouveau' | 'league';
  title: string;
  author: string;
  month: string;        // e.g. "December 2026"
  blurb: string;
  coverUrl?: string;
  sessions: Session[];
  current?: boolean;
}

export const catalogue: CatalogueBook[] = [
  {
    id: 'baba-segi',
    shelf: 'nouveau',
    title: "The Secret Lives of Baba Segi's Wives",
    author: 'Lola Shoneyin',
    month: 'December 2026',
    blurb: 'Four wives, one husband and a household full of secrets. Read it, watch the film adaptation, then come and talk about both.',
    coverUrl: 'baba-segi-cover.jpg',
    current: true,
    sessions: [
      { date: '2026-12-13', label: 'Silent reading', time: '8:45 PM WAT' },
      { date: '2026-12-20', label: 'Read-aloud' },
      { date: '2026-12-26', label: 'First meet' },
    ],
  },
];

export const clubhouseUrl = 'https://www.clubhouse.com/i/the-secret-lives-of-baba-segis-wives/DQPda9GP';

export function nextSession(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const all = catalogue.flatMap((b) => b.sessions.map((s) => ({ ...s, book: b })));
  return all.filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', opts);
}
