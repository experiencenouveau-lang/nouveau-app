import { useState } from 'preact/hooks';
import { useCatalogue } from '../lib/catalogue';
import { useBooks, useMember } from '../lib/hooks';
import { AddBookSheet, Cover, FooterIcon, LinkMembership } from '../components';
import { ReadingPlan, SessionRow } from '../components-club';
import { SITE_URL } from '../lib/member';
import { useEffect } from 'preact/hooks';
import { trackEvent } from '../lib/track';
import { LeaderboardCard } from '../components-leaderboard';
import { chapterFor } from '../lib/clubapi';
import { formatDate, sessionTimeLabel, todayIso } from '../lib/catalogue';
import { IconCalendar } from '../lib/icons';
import { QUESTION_SECONDS, useQuizzes } from '../lib/quiz';
import { Progress, pct } from '../components';
import { useClub } from '../lib/leagueclub';
import { ClubSpaceSection } from '../components-clubspace';
import { useClubsOn } from '../lib/clubspace';
import { MyClubCard } from '../components-myclub';
import { SwapCard } from '../components-swap';

export function Club() {
  const { current, clubhouse, events, nextBook, closes } = useCatalogue();
  const member = useMember();
  const club = useClub();
  const chapter = chapterFor(member?.city);
  const [showOther, setShowOther] = useState(false);
  const books = useBooks();
  const [adding, setAdding] = useState(false);
  const mine = current && books?.find((b) => b.catalogueId === current.id);
  useEffect(() => { trackEvent('club_viewed'); }, []);
  const { sets, results } = useQuizzes(current?.id);
  const progress = mine?.progress ?? 0;
  const clubsOn = useClubsOn();
  const inClub = !!club && clubsOn;
  const [showNouveau, setShowNouveau] = useState(false);
  const nouveauOpen = !inClub || showNouveau;

  return (
    <div class="page">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <h1 class="h1">Club</h1>
      {inClub && <section class="section" style={{ marginTop: 0 }}><ClubSpaceSection club={club!} /></section>}
      {club && !clubsOn && <section class="section" style={{ marginTop: 0 }}><MyClubCard club={club} /></section>}
      {inClub && current && (
        <section class="section">
          <div class="card nv-collapse">
            <div style={{ width: 44, flex: 'none' }}><Cover title={current.title} author={current.author} url={current.coverUrl} /></div>
            <div style={{ minWidth: 0, flex: 1 }}><p class="small" style={{ margin: 0 }}>Also reading with Nouveau?</p><p class="h3" style={{ marginTop: 2 }}>{current.title}</p></div>
            <button class="btn btn-sm btn-ghost" aria-expanded={showNouveau} onClick={() => setShowNouveau(!showNouveau)}>{showNouveau ? 'Hide' : 'Show'}</button>
          </div>
        </section>
      )}

      {current && (!inClub || showNouveau) && (
        <>
          <a class="card section" href={`#/club/${current.id}`} style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
            <div style={{ width: 64, flex: 'none' }}><Cover title={current.title} author={current.author} url={current.coverUrl} /></div>
            <div style={{ minWidth: 0 }}>
              <span class="tag">{current.month}</span>
              <p class="h3" style={{ marginTop: 8 }}>{current.title}</p>
              <p class="small" style={{ margin: '2px 0 0' }}>{current.author}</p>
            </div>
          </a>

          <section class="section">
            <div class="section-head">
              <p class="eyebrow" style={{ margin: 0 }}>Reading plan</p>
              {!mine && <button class="link" onClick={() => setAdding(true)}>Start the book</button>}
            </div>
            <ReadingPlan book={current} mine={mine} />
          </section>

          <section class="section">
            <p class="eyebrow">Sessions</p>
            <div>{current.sessions.map((s) => <SessionRow s={s} book={current} clubhouse={clubhouse} />)}</div>
          </section>
        </>
      )}

      {nouveauOpen && (() => {
        const today = todayIso();
        const upcoming = events.filter((e) => e.date >= today);
        const mineEv = upcoming.filter((e) => /^all$/i.test(e.chapter) || (chapter && e.chapter.toLowerCase().includes(chapter.city.toLowerCase())));
        const other = upcoming.filter((e) => !mineEv.includes(e));
        if (!upcoming.length) return null;
        const row = (e: typeof upcoming[number]) => {
          const t = e.time ? sessionTimeLabel({ date: e.date, label: e.title, time: e.time }) : null;
          return (
            <div class="session">
              <span class="h3" style={{ fontWeight: 400 }}>{e.title}</span>
              <span class="tag">{formatDate(e.date)}</span>
              <span class="when">{[t ? t.local + (t.wat ? ` · ${t.wat}` : '') : '', /^all$/i.test(e.chapter) ? 'All chapters' : e.chapter, e.venue].filter(Boolean).join(' · ')}</span>
              {(e.details || e.link) && <span class="acts">{e.details && <span class="small">{e.details}</span>}{e.link && <a href={e.link} target="_blank" rel="noopener">Details →</a>}</span>}
            </div>
          );
        };
        return (
          <section class="section">
            <p class="eyebrow">Events{chapter ? ` · ${chapter.city} chapter` : ''}</p>
            {mineEv.length ? <div>{mineEv.map(row)}</div> : <p class="text">No events for your chapter yet.</p>}
            {other.length > 0 && (
              <>
                <button class="link" style={{ marginTop: 12 }} onClick={() => setShowOther(!showOther)}>{showOther ? 'Hide' : 'Show'} other chapters ({other.length})</button>
                {showOther && <div>{other.map(row)}</div>}
              </>
            )}
          </section>
        );
      })()}

      {current && nouveauOpen && (
        <section class="section">
          <p class="eyebrow">Leaderboard · {current.month}</p>
          <LeaderboardCard book={current.title} closes={closes} />
          {nextBook && <div class="notice" style={{ marginTop: 12 }}><p class="small" style={{ margin: 0 }}>Next month</p><p class="h3" style={{ marginTop: 4 }}>{nextBook.title}{nextBook.author ? ` by ${nextBook.author}` : ''}</p>{nextBook.chosenBy && <p class="small" style={{ marginTop: 2 }}>Chosen by {nextBook.chosenBy}</p>}</div>}
        </section>
      )}

      {nouveauOpen && <SwapCard />}

      {nouveauOpen && <section class="section">
        <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Quizzes</p>{sets.some((x) => x.status === 'draft') && <span class="small">Draft</span>}</div>
        {sets.length ? (
          <div class="quiz-list">
            {sets.map((q) => {
              const open = !!mine && progress >= q.unlockAt;
              const r = results[q.id];
              return (
                <a class={`card quiz-card ${open ? '' : 'locked'}`} href={`#/quiz/${encodeURIComponent(q.id)}`}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p class="h3">{q.title}</p>
                    <p class="small" style={{ marginTop: 2 }}>{q.questions.length} questions · {QUESTION_SECONDS}s each · {open ? (r ? `Your score: ${(r.first ?? r).score} of ${(r.first ?? r).total}${r.first && r.at !== r.first.at ? ' · counted' : ''}` : 'Ready') : `Unlocks at ${pct(q.unlockAt)}`}</p>
                    {!open && <div style={{ marginTop: 10 }}><Progress value={Math.min(1, progress / q.unlockAt)} /></div>}
                  </div>
                  <span class={`tag ${open ? '' : 'tag-muted'}`}>{open ? (r ? 'Retake' : 'Start') : 'Locked'}</span>
                </a>
              );
            })}
          </div>
        ) : (
          <div class="card"><p class="h3">Quizzes for this book are on the way</p><p class="text" style={{ marginTop: 4 }}>They unlock chapter by chapter as you read.</p></div>
        )}
        <div class="card" style={{ marginTop: 12 }}>
          <span class="tag">League</span>
          <p class="h3" style={{ marginTop: 10 }}>League trivia</p>
          <p class="text" style={{ marginTop: 6 }}>Timed rounds on the quarter's shared titles, for Nouveau and partner clubs.</p>
        </div>
      </section>}

      {member === null && !inClub && (
        <section class="section">
          <p class="eyebrow">Membership</p>
          <div class="card">
            <p class="h3">Signed up on the website?</p>
            <p class="text" style={{ marginTop: 4 }}>Link your membership to bring in your name and city.</p>
            <LinkMembership />
          </div>
        </section>
      )}
      {member?.status === 'waitlist' && (
        <section class="section">
          <div class="notice"><p class="h3">You're on the waitlist</p><p class="text" style={{ marginTop: 4 }}>Your confirmation email arrives within 3 days of signing up. Start reading in the meantime.</p></div>
        </section>
      )}
      <p class="small" style={{ marginTop: 28 }}><a class="link" href={SITE_URL} target="_blank" rel="noopener">experiencenouveau.com</a></p>

      <FooterIcon />
      {adding && current && <AddBookSheet onClose={() => setAdding(false)} shelf="nouveau" catalogueId={current.id} presetTitle={current.title} presetAuthor={current.author} coverUrl={current.coverUrl} preferElsewhere />}
    </div>
  );
}
