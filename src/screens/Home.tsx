import { useState } from 'preact/hooks';
import { Book, dayKey } from '../lib/db';
import { useBooks, useDisplayName, useLog, useMember } from '../lib/hooks';
import { formatDate, nextSession, planStatus, sessionTimeLabel, todayIso, useCatalogue } from '../lib/catalogue';
import { chapterFor } from '../lib/clubapi';
import { clubBookId, isOwnBooks, matchesClubBook, onAccent, useClubSpace, useHomeClub } from '../lib/clubspace';
import { GUIDE_URL, inIosBrowser } from '../lib/member';
import { STAGING } from '../lib/track';
import { BookTile, Cover, FooterIcon, Progress, UpdatePageSheet, pct, ProgressRing } from '../components';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function weekMinutes(log: Record<string, number>) {
  let total = 0;
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); total += log[dayKey(d)] ?? 0; }
  return Math.round(total);
}

/** Days with at least a minute of reading in the current calendar month. Never resets mid-month. */
export function daysReadThisMonth(log: Record<string, number>, now = new Date()) {
  let n = 0;
  const d = new Date(now.getFullYear(), now.getMonth(), 1);
  while (d.getMonth() === now.getMonth() && d <= now) { if ((log[dayKey(d)] ?? 0) >= 1) n++; d.setDate(d.getDate() + 1); }
  return n;
}

const STATUS = { 'on-track': 'On track', close: 'Nearly there', behind: 'At your own pace', done: 'Finished' } as const;

export function Home() {
  const books = useBooks();
  const log = useLog();
  const name = useDisplayName();
  const member = useMember();
  const { club, inClub, showNouveau } = useHomeClub();
  const space = useClubSpace(club?.code);
  const { catalogue: all, current: nvMonth } = useCatalogue();
  // Nouveau is the default club; in a League club its book and sessions show only to members who follow Nouveau.
  const month = showNouveau ? nvMonth : null;
  const catalogue = showNouveau ? all : [];
  const own = inClub && isOwnBooks(space?.club);
  const cBook = inClub && !own ? space?.book ?? null : null;
  const cId = cBook?.id ? clubBookId(space!.club.code, cBook.id) : '';
  const cMine = cBook && (books ?? []).find((b) => b.catalogueId === cId || matchesClubBook(cId, b.title));
  const today = todayIso();
  const cEvent = inClub ? (space?.events ?? []).filter((e) => e.date >= today)[0] : undefined;
  const [updating, setUpdating] = useState<Book | null>(null);
  const [installTip, setInstallTip] = useState(() => { try { return !STAGING && inIosBrowser() && !localStorage.getItem('nv_install_tip'); } catch { return false; } });
  const hideTip = () => { setInstallTip(false); try { localStorage.setItem('nv_install_tip', '1'); } catch { /* storage blocked */ } };

  const reading = (books ?? []).filter((b) => !b.finishedAt).sort((a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt));
  const current = reading[0];
  const others = reading.slice(1);
  const monthBook = month && (books ?? []).find((b) => b.catalogueId === month.id);
  const next = nextSession(catalogue);
  const nextTime = next && sessionTimeLabel(next);
  const plan = month && monthBook && planStatus(month, monthBook.progress);
  const minutes = weekMinutes(log), days = daysReadThisMonth(log);
  const hasStats = minutes > 0 || reading.length > 0;

  return (
    <div class="page-wide">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <p class="eyebrow">{greeting()}{name ? `, ${name}` : ''}</p>
      <h1 class="h1">Your <span class="accent underline">reading</span></h1>
      {((member && showNouveau) || club) && <div class="member-line">
        {club && <a class="tag" href="#/club" style={space?.club.accent ? { background: space.club.accent, color: onAccent(space.club.accent) } : undefined}>{club.name}</a>}
        {member && showNouveau && <><span class="tag">{member.pioneer ? 'Pioneer' : member.status === 'member' ? 'Member' : 'Waitlist'}</span><span class="tag">{chapterFor(member.city)?.city ?? 'Online'}</span></>}
      </div>}

      {installTip && (
        <div class="card install-tip">
          <p class="h3">Keep Nouveau on your Home Screen</p>
          <p class="text" style={{ marginTop: 4 }}>Tap Share, then "Add to Home Screen". Then open Nouveau from your Home Screen and link your membership there with your email: the Home Screen app keeps its own data, separate from Safari.</p>
          <div class="row" style={{ gap: 18, marginTop: 10 }}>
            <a class="small link" href={`${GUIDE_URL}#install`} target="_blank" rel="noopener">Show me how</a>
            <button class="small link" onClick={hideTip}>Got it</button>
          </div>
        </div>
      )}

      <div class="dash">
        <div class="col-main">
          {books && (current ? (
            <div class="card section" style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
              <div style={{ width: 92, flex: 'none' }}><Cover book={current} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p class="small" style={{ margin: 0 }}>{current.kind === 'audio' ? 'Continue listening' : 'Continue reading'}</p>
                <p class="h3" style={{ marginTop: 4 }}>{current.title}</p>
                <p class="small" style={{ margin: '2px 0 0' }}>{current.author}</p>
                <div class="row" style={{ justifyContent: 'space-between', marginTop: 12, gap: 10, alignItems: 'center' }}>
                  <span class="row" style={{ gap: 12, alignItems: 'center', minWidth: 0 }}><ProgressRing value={current.progress} size={56} />
                    {current.kind === 'elsewhere' && <span class="small">p. {current.currentPage} of {current.totalPages}</span>}</span>
                  {current.kind === 'epub'
                    ? <a class="btn btn-sm" href={`#/read/${current.id}`}>Continue</a>
                    : current.kind === 'audio'
                      ? <a class="btn btn-sm" href={`#/listen/${current.id}`}>Listen</a>
                      : <button class="btn btn-sm" onClick={() => setUpdating(current)}>Update page</button>}
                </div>
              </div>
            </div>
          ) : (
            <div class="empty section">
              <p class="h3">Nothing on your desk yet</p>
              <p class="text">{own ? 'Add the book you\'re reading, or start a reading session.' : inClub && !cBook ? "Your club's book appears here once your host sets it. Add one of your own meanwhile." : "Start this month's book, or add one of your own."}</p>
              <div class="row" style={{ justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                {own && <a class="btn btn-sm" href="#/timer">Start reading</a>}
                {cBook && <a class="btn btn-sm" href="#/club">Start {cBook.title.length > 28 ? "this month's book" : cBook.title}</a>}
                {!cBook && month && <a class="btn btn-sm" href={`#/club/${month.id}`}>Start {month.title.length > 28 ? "this month's book" : month.title}</a>}
                <a class="btn btn-ghost btn-sm" href="#/library/mine">My books</a>
              </div>
            </div>
          ))}

          {hasStats ? (
            <div class="stats section" style={{ marginTop: 16 }}>
              <div class="stat"><b>{minutes}</b><span>Minutes this week</span></div>
              <div class="stat"><b>{days}</b><span>Days read this month</span></div>
              <div class="stat"><b>{reading.length}</b><span>In progress</span></div>
            </div>
          ) : books && <p class="small" style={{ marginTop: 14 }}>Your reading time appears here once you start. Read at your own pace.</p>}

          {others.length > 0 && (
            <section class="section">
              <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Also reading</p><a class="link" href="#/library/mine">See all</a></div>
              <div class="grid-books">{others.map((b) => <BookTile book={b} />)}</div>
            </section>
          )}
        </div>

        <div class="col-side">
          {cBook && (
            <section class="section">
              <p class="eyebrow">This month at {club!.name}</p>
              <a class="card" href="#/club" style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
                <div style={{ width: 64, flex: 'none' }}><Cover title={cBook.title} author={cBook.author} url={cBook.cover || undefined} /></div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p class="h3">{cBook.title}</p>
                  {cBook.author && <p class="small" style={{ margin: '2px 0 0' }}>{cBook.author}</p>}
                  {cMine && <div style={{ marginTop: 10 }}><Progress value={cMine.progress} /></div>}
                  {cBook.ends && <p class="small" style={{ marginTop: 8 }}>Until {formatDate(cBook.ends)}</p>}
                </div>
              </a>
            </section>
          )}
          {own && space?.totals && (
            <section class="section">
              <p class="eyebrow">This month at {club!.name}</p>
              <a class="card" href="#/club" style={{ display: 'block' }}>
                <p class="h3">{space.totals.minutes >= 120 ? `${Math.round(space.totals.minutes / 6) / 10} hours` : `${space.totals.minutes} minutes`} read together</p>
                <p class="small" style={{ marginTop: 4 }}>{space.totals.reading} reading · {space.totals.finished} book{space.totals.finished === 1 ? '' : 's'} finished</p>
              </a>
              <a class="btn btn-sm btn-ghost" href="#/timer" style={{ marginTop: 12 }}>Start a reading session</a>
            </section>
          )}
          {cEvent && (
            <section class="section">
              <p class="eyebrow">{own ? 'Next club session' : 'Next club event'}</p>
              <a class="card" href="#/club" style={{ display: 'block' }}>
                <span class="tag">{formatDate(cEvent.date)}</span>
                <p class="h3" style={{ marginTop: 10 }}>{cEvent.title}</p>
                {cEvent.time && <p class="small" style={{ marginTop: 2 }}>{cEvent.time}</p>}
              </a>
            </section>
          )}
          {month && (
            <section class="section">
              <p class="eyebrow">This month at Nouveau</p>
              <a class="card" href="#/club" style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
                <div style={{ width: 64, flex: 'none' }}><Cover title={month.title} author={month.author} url={month.coverUrl} /></div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p class="h3">{month.title}</p>
                  <p class="small" style={{ margin: '2px 0 0' }}>{month.author}</p>
                  {monthBook && <div style={{ marginTop: 10 }}><Progress value={monthBook.progress} /></div>}
                  {plan && <p class="small" style={{ marginTop: 8 }}>Aim for {pct(plan.next.target)} by {formatDate(plan.next.by)} · <span class={`status ${plan.state}`}>{STATUS[plan.state]}</span></p>}
                </div>
              </a>
            </section>
          )}
          {next && (
            <section class="section">
              <p class="eyebrow">Next session</p>
              <a class="card" href="#/club" style={{ display: 'block' }}>
                <span class="tag">{formatDate(next.date)}</span>
                <p class="h3" style={{ marginTop: 10 }}>{next.label}</p>
                {next.details && <p class="small" style={{ marginTop: 2, color: 'var(--navy)' }}>{next.details}</p>}
                <p class="small" style={{ marginTop: 2 }}>{nextTime!.local}{nextTime!.wat ? ` · ${nextTime!.wat}` : ''}</p>
              </a>
            </section>
          )}
        </div>
      </div>

      <FooterIcon />
      {updating && <UpdatePageSheet book={updating} onClose={() => setUpdating(null)} />}
    </div>
  );
}
