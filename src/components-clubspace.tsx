// A League club's own space on the Club tab: its identity (with Nouveau's marks kept), book of the month,
// events, quizzes and club leaderboard. Members never share book files: each adds their own copy.
import { useEffect, useState } from 'preact/hooks';
import { MyClub, shareClub, deviceId } from './lib/leagueclub';
import { ClubBook, ClubBrand, ClubSpace, clubBookId, isOwnBooks, myMonthMinutes, fetchOpenTable, matchesClubBook, onAccent, syncClubProgress, useClubSpace } from './lib/clubspace';
import { useBooks, useMember } from './lib/hooks';
import { getSettings } from './lib/db';
import { AddBookSheet, Cover, Progress, Toast, pct } from './components';
import { QUESTION_SECONDS, useQuizzes } from './lib/quiz';
import { myHash } from './lib/clubapi';
import { formatDate, todayIso } from './lib/catalogue';

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** The club's mark: its logo, or its initials on its colour. */
export function ClubMark({ club, size = 56 }: { club: Pick<ClubBrand, 'name' | 'logo' | 'accent'>; size?: number }) {
  const bg = club.accent || '#28326F';
  return club.logo
    ? <img class="club-mark" src={club.logo} alt="" width={size} height={size} style={{ width: size, height: size }} />
    : <span class="club-mark" style={{ width: size, height: size, background: bg, color: onAccent(bg), fontSize: size * 0.36 }}>{initials(club.name)}</span>;
}

/** Club header: the club's own name, tagline, colour and logo, signed "on Nouveau". */
export function ClubHeader({ club, actions }: { club: ClubBrand; actions?: preact.ComponentChildren }) {
  const accent = club.accent || '#28326F';
  const where = [club.city, club.country].filter(Boolean).join(', ');
  return (
    <div class="card club-head" style={{ ['--club' as string]: accent }}>
      <div class="club-band" />
      <div class="row" style={{ gap: 14, alignItems: 'center' }}>
        <ClubMark club={club} />
        <div style={{ minWidth: 0 }}>
          <p class="h3 club-name">{club.name}</p>
          {club.tagline && <p class="small" style={{ margin: '2px 0 0' }}>{club.tagline}</p>}
          <p class="small" style={{ margin: '2px 0 0' }}>{where}{club.joined ? `${where ? ' · ' : ''}${club.joined} on the app` : ''}</p>
        </div>
      </div>
      <p class="on-nouveau"><img src="brand/nouveau-icon-small.svg" alt="" width="14" height="14" /> on Nouveau · League club</p>
      {actions && <div class="actions" style={{ justifyContent: 'flex-start', marginTop: 14 }}>{actions}</div>}
    </div>
  );
}

async function displayName(fallback?: string) {
  const s = await getSettings();
  return s.name?.trim() || fallback || 'Member';
}

export function ClubSpaceSection({ club }: { club: MyClub }) {
  const space = useClubSpace(club.code);
  const books = useBooks();
  const member = useMember();
  const [toast, setToast] = useState('');
  const [adding, setAdding] = useState(false);
  const [me, setMe] = useState('');
  const book = space?.book ?? null;
  const bookId = book?.id ? clubBookId(club.code, book.id) : '';
  const mine = book && books?.find((b) => b.catalogueId === bookId || matchesClubBook(bookId, b.title));
  const { sets, results } = useQuizzes(bookId || undefined);
  const progress = mine?.progress ?? 0;

  useEffect(() => { deviceId().then(myHash).then(setMe); }, []);
  // Let the host see how far along the member is (once per whole-percent change).
  useEffect(() => {
    if (!mine || !book || isOwnBooks(space?.club)) return;
    displayName(member?.firstName).then((n) => syncClubProgress(club.code, book.id, mine, n));
  }, [mine?.progress, bookId]);

  async function share() {
    const r = await shareClub(club);
    if (r === 'copied') setToast('Club link copied');
    else if (r === 'failed') setToast("Couldn't share. Ask your club host for the link.");
  }

  const brand: ClubBrand = space?.club ?? { code: club.code, name: club.name, city: club.city, country: club.country, tagline: '', accent: '', logo: '', visible: true, joined: club.joined };
  const today = todayIso();
  const events = (space?.events ?? []).filter((e) => e.date >= today);

  const accent = brand.accent || '#28326F';
  const own = isOwnBooks(space?.club);
  return (
    <div class="club-space" style={{ ['--club' as string]: accent, ['--club-ink' as string]: onAccent(accent) }}>
      <ClubHeader club={brand} actions={<>
        <button class="btn btn-sm" onClick={share}>Invite members</button>
        <a class="btn btn-sm btn-ghost" href="#/library/league">League table</a>
      </>} />

      {own && space && <OwnBooksSection space={space} me={me} />}

      {!own && <section class="section" style={{ marginTop: 24 }}>
        <div class="section-head">
          <p class="eyebrow" style={{ margin: 0 }}>Book of the month</p>
          {book && !mine && <button class="btn btn-sm" onClick={() => setAdding(true)}>Start the book</button>}
        </div>
        {book ? (
          <div class="card" style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
            <div style={{ width: 64, flex: 'none' }}><Cover title={book.title} author={book.author} url={book.cover || undefined} /></div>
            <div style={{ minWidth: 0, flex: 1 }}>
              {(book.starts || book.ends) && <span class="tag club-tag">{[book.starts && formatDate(book.starts), book.ends && formatDate(book.ends)].filter(Boolean).join(' to ')}</span>}
              <p class="h3" style={{ marginTop: 8 }}>{book.title}</p>
              {book.author && <p class="small" style={{ margin: '2px 0 0' }}>{book.author}</p>}
              {mine
                ? <div style={{ marginTop: 12 }}><Progress value={progress} /><div class="row" style={{ justifyContent: 'space-between', marginTop: 8, gap: 8 }}><span class="small">You're at {pct(progress)}</span><a class="btn btn-sm btn-ghost" href={`#/book/${mine.id}`}>Update</a></div></div>
                : <p class="small" style={{ marginTop: 10 }}>Add your copy (EPUB, audiobook or a print book you log by page) to track progress and unlock quizzes.</p>}
            </div>
          </div>
        ) : (
          <div class="card"><p class="h3">This month's book is coming</p><p class="text" style={{ marginTop: 4 }}>Your host will set it here.</p></div>
        )}
      </section>}

      {space && !own && <ReadingList space={space} pastLimit={3} />}

      {events.length > 0 && (
        <section class="section">
          <p class="eyebrow">{own ? 'Club sessions' : 'Club events'}</p>
          <div>{events.map((e) => (
            <div class="session">
              <span class="h3" style={{ fontWeight: 400 }}>{e.title}</span>
              <span class="tag club-tag">{formatDate(e.date)}</span>
              <span class="when">{[e.time, e.membersOnly ? 'Venue shared with members' : e.venue].filter(Boolean).join(' · ')}</span>
              {(e.details || e.link) && <span class="acts">{e.details && <span class="small">{e.details}</span>}{e.link && <a href={e.link} target="_blank" rel="noopener">Details →</a>}</span>}
            </div>
          ))}</div>
        </section>
      )}

      {book && !own && (
        <section class="section">
          <p class="eyebrow">Club quizzes</p>
          {sets.length ? (
            <div class="quiz-list">
              {sets.map((q) => {
                const open = !!mine && progress >= q.unlockAt;
                const r = results[q.id];
                return (
                  <a class={`card quiz-card ${open ? '' : 'locked'}`} href={`#/quiz/${encodeURIComponent(q.id)}`}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p class="h3">{q.title}</p>
                      <p class="small" style={{ marginTop: 2 }}>{q.questions.length} question{q.questions.length === 1 ? "" : "s"} · {QUESTION_SECONDS}s each · {open ? (r ? `Your score: ${(r.first ?? r).score} of ${(r.first ?? r).total}` : 'Ready') : !mine ? 'Add the book to unlock' : `Unlocks at ${pct(q.unlockAt)}`}</p>
                      {!open && mine && q.unlockAt > 0 && <div style={{ marginTop: 10 }}><Progress value={Math.min(1, progress / q.unlockAt)} /></div>}
                    </div>
                    <span class={`tag ${open ? 'club-tag' : 'tag-muted'}`}>{open ? (r ? 'Retake' : 'Start') : 'Locked'}</span>
                  </a>
                );
              })}
            </div>
          ) : <div class="card"><p class="text">No quizzes yet. Your host can add them.</p></div>}
        </section>
      )}

      {book && !own && space && space.leaderboard.length > 0 && <ClubBoard space={space} me={me} />}

      <section class="section"><OpenLeagueTable mine={club} limit={5} /></section>

      {adding && book && <AddBookSheet onClose={() => setAdding(false)} shelf="league" catalogueId={bookId} presetTitle={book.title} presetAuthor={book.author} coverUrl={book.cover || undefined} />}
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );
}

function ClubBoard({ space, me }: { space: ClubSpace; me: string }) {
  return (
    <section class="section">
      <p class="eyebrow">Club leaderboard</p>
      <ol class="league-list card" style={{ padding: '4px 20px' }}>
        {space.leaderboard.map((x) => (
          <li class={x.keyHash === me ? 'lg-mine' : ''}>
            <span class="lg-pos">{x.rank}</span>
            <span class="lg-club"><span class="h3">{x.name}{x.keyHash === me ? ' (you)' : ''}</span><span class="small">{x.sets} quiz{x.sets === 1 ? '' : 'zes'}</span></span>
            <span class="lg-pts">{x.score}<span class="small">/{x.total}</span></span>
          </li>
        ))}
      </ol>
      <p class="small" style={{ marginTop: 8 }}>First attempts count. Your club's activity also earns it points in the Open League.</p>
    </section>
  );
}

/** Is this League row my club? Compares the club's id (a salted hash of its code); older saved clubs fall back to name and city. */
export function isMyClub(me: { lid?: string; name: string; city?: string } | null | undefined, row: { lid?: string; name?: string; club?: string; city?: string }) {
  if (!me) return false;
  if (me.lid && row.lid) return me.lid === row.lid;
  const n = (row.name ?? row.club ?? '').toLowerCase();
  return n === me.name.toLowerCase() && (!me.city || !row.city || row.city.toLowerCase() === me.city.toLowerCase());
}

/** The Open League: clubs using Nouveau can appear here, ranked by the last 28 days of activity. Hosts can hide their club. */
export function OpenLeagueTable({ mine: me, limit }: { mine?: { lid?: string; name: string; city?: string } | null; limit?: number }) {
  const [data, setData] = useState<{ days: number; table: import('./lib/clubspace').OpenRow[] } | null | undefined>(undefined);
  useEffect(() => { fetchOpenTable().then(setData); }, []);
  if (data === undefined) return null;
  const all = data?.table ?? [], rows = limit ? all.slice(0, limit) : all;
  return (
    <section style={{ marginBottom: 40 }}>
      <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Open League</p><span class="small">Last {data?.days ?? 28} days</span></div>
      {rows.length ? (
        <ol class="league-list">
          {rows.map((c) => {
            const mine = isMyClub(me, c);
            return (
              <li class={mine ? 'lg-mine' : undefined}>
                <span class="lg-pos">{c.rank}</span>
                {c.nouveau ? <img class="club-mark" src="brand/nouveau-icon-navy-tile.svg" alt="" width={32} height={32} style={{ width: 32, height: 32 }} /> : <ClubMark club={c} size={32} />}
                <span class="lg-club"><span class="h3">{c.name}</span><span class="small">{[c.city, c.country].filter(Boolean).join(', ')}</span>
                  <span class="small">{c.readers} reading · {c.quizzes} quiz{c.quizzes === 1 ? '' : 'zes'} · {c.events} event{c.events === 1 ? '' : 's'}</span>
                  {mine && <span class="row" style={{ gap: 6, marginTop: 6 }}><span class="tag tag-accent">Your club</span></span>}</span>
                <span class="lg-pts">{c.points}<span class="small"> pts</span></span>
              </li>
            );
          })}
        </ol>
      ) : <div class="card"><p class="text">Clubs appear here once they start reading together in the app.</p></div>}
      {limit && all.length > limit ? <a class="btn btn-sm btn-ghost" style={{ marginTop: 12 }} href="#/library/league">See the full table</a> : null}
      <p class="small" style={{ marginTop: 12 }}>Every club using Nouveau can appear here; hosts can hide their club. Points: 1 per member reading, 1 per quiz played, 2 per club event held (events scheduled ahead).</p>
    </section>
  );
}

/** When the next book starts: its own date, or when the current one ends. */
export function nextStartLabel(next: ClubBook, current: ClubBook | null) {
  if (next.starts) return `Starts ${formatDate(next.starts)}`;
  if (current?.ends) return `Starts after ${formatDate(current.ends)}`;
  return 'Coming soon';
}

/** The club's reading list beyond this month: the up-next book and the books already read. */
export function ReadingList({ space, pastLimit }: { space: ClubSpace; pastLimit?: number }) {
  const next = space.next ?? null, past = space.past ?? [];
  if (!next && !past.length) return null;
  const shown = pastLimit ? past.slice(0, pastLimit) : past;
  return (
    <>
      {next && (
        <section class="section">
          <p class="eyebrow">Up next</p>
          <div class="card" style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
            <div style={{ width: 52, flex: 'none' }}><Cover title={next.title} author={next.author} url={next.cover || undefined} /></div>
            <div style={{ minWidth: 0 }}>
              <span class="tag club-tag">{nextStartLabel(next, space.book)}</span>
              <p class="h3" style={{ marginTop: 8 }}>{next.title}</p>
              {next.author && <p class="small" style={{ margin: '2px 0 0' }}>{next.author}</p>}
            </div>
          </div>
        </section>
      )}
      {past.length > 0 && (
        <section class="section">
          <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Past reads</p>{pastLimit && past.length > pastLimit ? <a class="link" href="#/library/club">See all {past.length}</a> : <span class="small">{past.length} book{past.length === 1 ? '' : 's'}</span>}</div>
          <div class="card" style={{ padding: '4px 20px' }}>
            {shown.map((b) => (
              <div class="shelf-row">
                <div class="cover-sm"><Cover title={b.title} author={b.author} url={b.cover || undefined} /></div>
                <div style={{ minWidth: 0 }}><p class="h3" style={{ fontSize: 16 }}>{b.title}</p><p class="small" style={{ margin: '2px 0 0' }}>{[b.author, b.ends && formatMonth(b.ends)].filter(Boolean).join(' · ')}</p></div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
const formatMonth = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return isNaN(+d) ? '' : d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }); };

/** Read your own clubs: everyone reads their own book. The club shares sessions, what members are reading and the month's reading. */
export function OwnBooksSection({ space, me, compact = false }: { space: ClubSpace; me: string; compact?: boolean }) {
  const t = space.totals, shelf = space.shelf ?? [];
  const [mine, setMine] = useState(0);
  useEffect(() => { const f = () => myMonthMinutes().then(setMine); f(); window.addEventListener('nv:log', f); return () => window.removeEventListener('nv:log', f); }, []);
  const hours = t ? (t.minutes >= 120 ? `${Math.round(t.minutes / 6) / 10} h` : `${t.minutes} min`) : '0 min';
  const md = t?.month ? new Date(t.month.slice(0, 7) + '-15T12:00:00') : null;
  const monthName = md && !isNaN(+md) ? md.toLocaleDateString('en-GB', { month: 'long' }) : 'This month';
  return (
    <>
      {!compact && (
        <section class="section" style={{ marginTop: 24 }}>
          <div class="card" style={{ display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}><p class="h3">Read with your club</p><p class="small" style={{ marginTop: 2 }}>Any book. Time a session and it counts towards the club's month.</p></div>
            <a class="btn btn-sm" href="#/timer">Start reading</a>
          </div>
        </section>
      )}
      <section class="section">
        <p class="eyebrow">{monthName} together</p>
        <div class="totals">
          <div class="stat"><b>{hours}</b><span>read</span></div>
          <div class="stat"><b>{t?.finished ?? 0}</b><span>book{t?.finished === 1 ? '' : 's'} finished</span></div>
          <div class="stat"><b>{t?.reading ?? 0}</b><span>reading</span></div>
        </div>
      </section>
      <section class="section">
        <p class="eyebrow">Reading now</p>
        {space.member === false ? <div class="card"><p class="text">Join the club to see what members are reading.</p></div>
          : shelf.length ? (
          <div class="card" style={{ padding: '4px 20px' }}>
            {shelf.map((x) => (
              <div class="reader-row">
                <span class="reader-dot" style={{ background: 'var(--club)', color: 'var(--club-ink)' }}>{x.name.slice(0, 1).toUpperCase()}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p class="h3" style={{ fontSize: 16 }}>{x.name}{x.id === me ? ' (you)' : ''}</p>
                  <p class="small" style={{ margin: '2px 0 0' }}>{x.title ? `${x.title}${x.author ? ' · ' + x.author : ''}` : 'Reading'}{x.id === me && mine ? ` · you've read ${mine} min this month` : ''}</p>
                  {x.title && x.progress > 0 && <div style={{ marginTop: 8 }}><Progress value={x.progress} /></div>}
                </div>
              </div>
            ))}
          </div>
        ) : <div class="card"><p class="text">No one has shared a book yet. Start a reading session, or add the book you're reading in Library, and it shows here.</p></div>}
      </section>
    </>
  );
}
