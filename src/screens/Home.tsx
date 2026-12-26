import { useState } from 'preact/hooks';
import { Book, dayKey } from '../lib/db';
import { useBooks, useDisplayName, useLog, useMember } from '../lib/hooks';
import { formatDate, nextSession, planStatus, sessionTimeLabel, useCatalogue } from '../lib/catalogue';
import { chapterFor } from '../lib/clubapi';
import { useClub } from '../lib/leagueclub';
import { GUIDE_URL, inIosBrowser } from '../lib/member';
import { STAGING } from '../lib/track';
import { BookTile, Cover, FooterIcon, Progress, UpdatePageSheet, pct } from '../components';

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
  const club = useClub();
  const { catalogue, current: month } = useCatalogue();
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
      {(member || club) && <div class="member-line">
        {member && <><span class="tag">{member.pioneer ? 'Pioneer' : member.status === 'member' ? 'Member' : 'Waitlist'}</span><span class="tag">{chapterFor(member.city)?.city ?? 'Online'}</span></>}
        {club && <a class="tag" href="#/club">{club.name}</a>}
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
                <p class="small" style={{ margin: '2px 0 12px' }}>{current.author}</p>
                <Progress value={current.progress} />
                <div class="row" style={{ justifyContent: 'space-between', marginTop: 14, gap: 10 }}>
                  <span class="small">{pct(current.progress)}{current.kind === 'elsewhere' ? ` · p. ${current.currentPage} of ${current.totalPages}` : ''}</span>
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
              <p class="text">Start this month's book, or add one of your own.</p>
              <div class="row" style={{ justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                {month && <a class="btn btn-sm" href={`#/club/${month.id}`}>Start {month.title.length > 28 ? "this month's book" : month.title}</a>}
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
          <section class="section">
            <p class="eyebrow">Bookstores</p>
            <a class="card" href="#/stores" style={{ display: 'block' }}>
              <p class="h3">Find a bookstore near you</p>
              <p class="small" style={{ marginTop: 2 }}>Verified stores first, with member offers and BookSwap drop-off points.</p>
            </a>
          </section>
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
