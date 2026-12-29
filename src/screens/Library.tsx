import { useEffect, useState } from 'preact/hooks';
import { useBooks } from '../lib/hooks';
import { useCatalogue } from '../lib/catalogue';
import { GUIDE_URL, SITE_URL } from '../lib/member';

// league.html went live on 5 Dec 2026.
const LEAGUE_SIGNUP_LIVE = true;
import { go } from '../lib/router';
import { useClub, CODE_RE } from '../lib/leagueclub';
import { OpenLeagueTable, OwnBooksSection, ReadingList } from '../components-clubspace';
import { ClubSpace, clubBookId, isOwnBooks, matchesClubBook, useClubSpace, useClubsOn, useHomeClub } from '../lib/clubspace';
import { deviceId } from '../lib/leagueclub';
import { myHash } from '../lib/clubapi';
import { InsightCard } from '../components-insight';
import { AddBookSheet, BookTile, Cover, FooterIcon, Progress } from '../components';

export function Library({ tab }: { tab?: string }) {
  const { club, inClub, showNouveau } = useHomeClub();
  const space = useClubSpace(club?.code);
  // Nouveau is the default club: a League club's members see their club's shelf instead (and Nouveau's too if they follow it).
  const TABS = [
    ...(inClub ? [{ id: 'club', label: club!.name.length <= 14 ? club!.name : 'Our club' }] : []),
    ...(showNouveau ? [{ id: 'nouveau', label: 'Nouveau' }] : []),
    { id: 'league', label: 'League' },
    { id: 'mine', label: 'My books' },
  ];
  const books = useBooks();
  const myClub = useClub();
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<'reading' | 'finished' | 'all'>('reading');
  const { catalogue, league } = useCatalogue();
  const clubsOn = useClubsOn();
  const cupStarted = league.some((c) => c.points > 0);
  const active = tab && TABS.some((t) => t.id === tab) ? tab : TABS[0].id;

  return (
    <div class="page-wide">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <div class="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <h1 class="h1">Library</h1>
        {active === 'mine' && <button class="btn btn-sm" onClick={() => setAdding(true)}>Add a book</button>}
      </div>

      <div class="segmented" role="tablist" style={{ marginTop: 24 }}>
        {TABS.map((t) => (
          <button role="tab" aria-selected={active === t.id} onClick={() => go(`/library/${t.id}`)}>{t.label}</button>
        ))}
      </div>

      <div class="section" style={{ marginTop: 28 }}>
        {active === 'club' && club && <ClubShelf space={space} />}

        {active === 'nouveau' && (<>
          <p class="eyebrow">Books of the month</p>
          <div class="grid-books">
            {catalogue.filter((c) => c.shelf === 'nouveau').map((c) => {
              const mine = books?.find((b) => b.catalogueId === c.id);
              return (
                <a class="book-tile" href={`#/club/${c.id}`}>
                  <Cover title={c.title} author={c.author} url={c.coverUrl} />
                  <p class="h3">{c.title}</p>
                  <p class="small" style={{ margin: '2px 0 8px' }}>{c.author}</p>
                  <span class="tag">{c.month}</span>
                  {mine && <Progress value={mine.progress} />}
                </a>
              );
            })}
          </div>
          {(() => { const cur = catalogue.find((c) => c.shelf === 'nouveau' && c.current) ?? catalogue.find((c) => c.shelf === 'nouveau'); return cur ? <a class="insight-link" href={`#/club/${cur.id}`}><InsightCard title={cur.title} author={cur.author} compact /></a> : null; })()}
          <p class="small" style={{ marginTop: 28 }}>Past months will build up here as the club reads.</p>
        </>)}

        {active === 'league' && clubsOn && <OpenLeagueTable myName={myClub?.name} />}
        {active === 'league' && (league.length && (!clubsOn || cupStarted) ? (
          <>
            <p class="eyebrow">{clubsOn ? "Founders' Cup" : 'League table'}</p>
            <ol class="league-list">
              {[...league].sort((a, b) => b.points - a.points || (parseInt(b.members) || 0) - (parseInt(a.members) || 0)).map((c, i) => (
                <li class={myClub && myClub.name.toLowerCase() === c.club.toLowerCase() ? 'lg-mine' : undefined}>
                  <span class="lg-pos">{i + 1}</span>
                  <span class="lg-club"><span class="h3">{c.club}</span><span class="small">{[c.city, c.country].filter(Boolean).join(', ')}{c.members ? ` · ${c.members} members` : ''}{c.joined ? ` · ${c.joined} on the app` : ''}</span>{(c.title || (myClub && myClub.name.toLowerCase() === c.club.toLowerCase())) && <span class="row" style={{ gap: 6, marginTop: 6 }}>{myClub && myClub.name.toLowerCase() === c.club.toLowerCase() && <span class="tag tag-accent">Your club</span>}{c.title && <span class="tag">{c.title}</span>}</span>}</span>
                  <span class="lg-pts">{c.points}<span class="small"> pts</span></span>
                </li>
              ))}
            </ol>
            <p class="small" style={{ marginTop: 16 }}>Points: 3 for a quarterly trivia win, 1 for taking part. {LEAGUE_SIGNUP_LIVE ? <a class="link" href={`${SITE_URL}/league.html`} target="_blank" rel="noopener">Sign up your club →</a> : <span>Club sign-up opens soon.</span>}</p>
          </>
        ) : (
          <div class="empty">
            <p class="h3">{clubsOn ? "The Founders' Cup is coming" : 'The League is forming'}</p>
            <p class="text">{clubsOn ? `${league.length ? league.length + ' clubs are in so far. ' : ''}Founding clubs read a shared book each round and score points every week. It starts as soon as three clubs are in.` : "Partner clubs read the same books, then face off in quarterly trivia. Clubs appear here once they're approved."}</p>
            {LEAGUE_SIGNUP_LIVE ? <a class="btn btn-sm" href={`${SITE_URL}/league.html`} target="_blank" rel="noopener">Sign up your club</a> : <span class="tag tag-muted">League sign-up opens soon</span>}
          </div>
        ))}

        {active === 'league' && !myClub && <ClubCodeForm />}

        {active === 'mine' && books && (books.length ? (
          <>
            <div class="chips" style={{ marginBottom: 24 }}>
              {(['reading', 'finished', 'all'] as const).map((f) => (
                <button class="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f === 'reading' ? 'Reading' : f === 'finished' ? 'Finished' : 'All'} · {books.filter((b) => f === 'all' || (f === 'finished') === !!b.finishedAt).length}
                </button>
              ))}
            </div>
            {(() => {
              const list = books.filter((b) => filter === 'all' || (filter === 'finished') === !!b.finishedAt);
              return list.length ? <div class="grid-books">{list.map((b) => <BookTile book={b} />)}</div>
                : <p class="text">{filter === 'finished' ? 'Books you finish will appear here.' : 'Nothing in progress. Pick something from the shelf.'}</p>;
            })()}
          </>
        ) : (
          <div class="empty">
            <p class="h3">Your shelf is empty</p>
            <p class="text">Import a DRM-free EPUB to read it here, or track a book you're reading on paper, Kindle or Apple Books.</p>
            <button class="btn btn-sm" onClick={() => setAdding(true)}>Add a book</button>
          </div>
        ))}
      </div>

      <FooterIcon />
      {adding && <AddBookSheet onClose={() => setAdding(false)} />}
    </div>
  );
}

/** For members using the Home Screen app: the club's link opens in the browser, so they type the club code here instead. */
function ClubCodeForm() {
  const [code, setCode] = useState('');
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (
    <form class="card" style={{ marginTop: 28 }} onSubmit={(e) => { e.preventDefault(); if (CODE_RE.test(clean)) location.hash = `#club=${clean}`; }}>
      <p class="h3">Is your club in the League?</p>
      <p class="text" style={{ marginTop: 4 }}>Enter the 8-character club code from your club rep to read with your club. <a class="link" href={`${GUIDE_URL}#league`} target="_blank" rel="noopener">How it works</a></p>
      <div class="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <input class="input code-input" style={{ letterSpacing: 3, textTransform: 'uppercase' }} maxLength={10} placeholder="ABCD2345" aria-label="Club code"
          autoCapitalize="characters" autoComplete="off" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
        <button class="btn" type="submit" disabled={!CODE_RE.test(clean)}>Join club</button>
      </div>
    </form>
  );
}

/** A club member's shelf: this month's book, the book up next and everything the club has read. */
function ClubShelf({ space }: { space: ClubSpace | null }) {
  const books = useBooks();
  const [me, setMe] = useState('');
  useEffect(() => { deviceId().then(myHash).then(setMe); }, []);
  if (!space) return <p class="text">Loading your club's shelf…</p>;
  if (isOwnBooks(space.club)) return <OwnBooksSection space={space} me={me} compact />;
  const b = space.book, id = b?.id ? clubBookId(space.club.code, b.id) : '';
  const mine = b && books?.find((x) => x.catalogueId === id || matchesClubBook(id, x.title));
  return (
    <>
      <p class="eyebrow">Book of the month</p>
      {b ? (
        <a class="card" href="#/club" style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
          <div style={{ width: 64, flex: 'none' }}><Cover title={b.title} author={b.author} url={b.cover || undefined} /></div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p class="h3">{b.title}</p>
            {b.author && <p class="small" style={{ margin: '2px 0 0' }}>{b.author}</p>}
            {mine && <div style={{ marginTop: 10 }}><Progress value={mine.progress} /></div>}
          </div>
        </a>
      ) : <div class="card"><p class="text">Your host hasn't set this month's book yet.</p></div>}
      <ReadingList space={space} />
      {!space.next && !(space.past ?? []).length && <p class="small" style={{ marginTop: 28 }}>Books your club reads will build up here.</p>}
    </>
  );
}
