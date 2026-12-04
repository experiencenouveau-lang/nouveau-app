import { useState } from 'preact/hooks';
import { useCatalogue } from '../lib/catalogue';
import { useBooks, useMember } from '../lib/hooks';
import { AddBookSheet, Cover, FooterIcon, LinkMembership } from '../components';
import { ReadingPlan, SessionRow } from '../components-club';
import { SITE_URL } from '../lib/member';
import { useEffect } from 'preact/hooks';
import { trackEvent } from '../lib/track';

export function Club() {
  const { current, clubhouse } = useCatalogue();
  const books = useBooks();
  const member = useMember();
  const [adding, setAdding] = useState(false);
  const mine = current && books?.find((b) => b.catalogueId === current.id);
  useEffect(() => { trackEvent('club_viewed'); }, []);

  return (
    <div class="page">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <h1 class="h1">Club</h1>

      {current && (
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

      <section class="section">
        <p class="eyebrow">Quizzes</p>
        <div class="card">
          <p class="h3">Book of the month quiz</p>
          <p class="text" style={{ marginTop: 6 }}>Questions by chapter range, unlocked as you read. Coming before the first meet.</p>
        </div>
        <div class="card" style={{ marginTop: 12 }}>
          <span class="tag">League</span>
          <p class="h3" style={{ marginTop: 10 }}>League trivia</p>
          <p class="text" style={{ marginTop: 6 }}>Timed rounds on the quarter's shared titles, for Nouveau and partner clubs.</p>
        </div>
      </section>

      {member === null && (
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
      <p class="small" style={{ marginTop: 28 }}><a class="link" href={SITE_URL} target="_blank" rel="noopener">nouveaubookclub.netlify.app</a></p>

      <FooterIcon />
      {adding && current && <AddBookSheet onClose={() => setAdding(false)} shelf="nouveau" catalogueId={current.id} presetTitle={current.title} presetAuthor={current.author} coverUrl={current.coverUrl} preferElsewhere />}
    </div>
  );
}
