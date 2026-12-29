import { Book } from './lib/db';
import { useEffect, useState } from 'preact/hooks';
import { CatalogueBook, Session, calendarUrl, doneNotice, lateTick, formatDate, planStatus, sessionState, sessionTimeLabel } from './lib/catalogue';
import { IconCalendar } from './lib/icons';
import { Progress, pct } from './components';
import { trackEvent } from './lib/track';
import { API_URL } from './lib/member';

/** Re-renders every minute so sessions turn "On now" and "Done" on time without a reload. */
function useMinute() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const h = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(h); }, []);
  return now;
}

/** The month's sessions. A session is struck out an hour after it starts; the latest done one carries the notice. */
export function SessionList({ book, clubhouse }: { book: CatalogueBook; clubhouse: string }) {
  const now = useMinute();
  const notice = doneNotice(book.sessions, now);
  useEffect(() => { if (notice) lateTick(notice.after, API_URL, now); }, [notice?.after.date]);
  return <div>{book.sessions.map((s) => <SessionRow s={s} book={book} clubhouse={clubhouse} now={now} notice={notice?.after === s ? notice.text : ''} />)}</div>;
}

export function SessionRow({ s, book, clubhouse, now = Date.now(), notice = '' }: { s: Session; book: CatalogueBook; clubhouse: string; now?: number; notice?: string }) {
  const t = sessionTimeLabel(s);
  const link = s.link || clubhouse;
  const cal = calendarUrl(s, book, link);
  const state = sessionState(s, now);
  return (
    <div class={`session ${state === 'done' ? 'past done' : ''}`}>
      <span class="h3" style={{ fontWeight: 400 }}>{state === 'done' ? <s>{s.label}</s> : s.label}</span>
      <span class="tag">{state === 'done' ? 'Done' : state === 'live' ? 'On now' : formatDate(s.date)}</span>
      {s.details && <span class="when details">{s.details}</span>}
      <span class="when">{state === 'done' ? formatDate(s.date) : `${t.local}${t.wat ? ` · ${t.wat}` : ''}`}</span>
      {state !== 'done' ? (
        <span class="acts">
          {state === 'upcoming' && cal && <a href={cal} target="_blank" rel="noopener" onClick={() => trackEvent('calendar_click', s.label)}><IconCalendar />Add to calendar</a>}
          <a href={link} target="_blank" rel="noopener" onClick={() => trackEvent('clubhouse_click', s.label)}>{state === 'live' ? 'Join now on Clubhouse →' : 'Join on Clubhouse →'}</a>
        </span>
      ) : notice ? <span class="session-notice" role="status">{notice}</span> : null}
    </div>
  );
}

const STATUS_TEXT = { 'on-track': 'On track', close: 'Nearly there', behind: 'At your own pace', done: 'Finished' } as const;

export function ReadingPlan({ book, mine }: { book: CatalogueBook; mine?: Book }) {
  const progress = mine?.progress ?? 0;
  const st = planStatus(book, progress);
  if (!st) return null;
  return (
    <div>
      {mine ? (
        <p class="text">
          Aim for <b style={{ fontWeight: 500 }}>{pct(st.next.target)}</b> by {st.next.label.toLowerCase()} on {formatDate(st.next.by)}.
          You're at {pct(progress)}. <span class={`status ${st.state}`}>{STATUS_TEXT[st.state]}</span>
        </p>
      ) : (
        <p class="text">Start the book to track your pace against the club's plan.</p>
      )}
      <ul class="plan">
        {st.plan.map((m) => (
          <li>
            <span>{m.label} · {formatDate(m.by)}</span>
            <span class="small">{pct(m.target)}</span>
            <Progress value={Math.min(1, progress / m.target)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
