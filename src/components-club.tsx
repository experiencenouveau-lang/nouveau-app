import { Book } from './lib/db';
import { CatalogueBook, Session, calendarUrl, formatDate, planStatus, sessionTimeLabel, todayIso } from './lib/catalogue';
import { IconCalendar } from './lib/icons';
import { Progress, pct } from './components';
import { trackEvent } from './lib/track';

export function SessionRow({ s, book, clubhouse }: { s: Session; book: CatalogueBook; clubhouse: string }) {
  const t = sessionTimeLabel(s);
  const cal = calendarUrl(s, book, clubhouse);
  const past = s.date < todayIso();
  return (
    <div class={`session ${past ? 'past' : ''}`}>
      <span class="h3" style={{ fontWeight: 400 }}>{s.label}</span>
      <span class="tag">{formatDate(s.date)}</span>
      <span class="when">{t.local}{t.wat ? ` · ${t.wat}` : ''}</span>
      {!past && (
        <span class="acts">
          {cal && <a href={cal} target="_blank" rel="noopener" onClick={() => trackEvent('calendar_click', s.label)}><IconCalendar />Add to calendar</a>}
          <a href={clubhouse} target="_blank" rel="noopener" onClick={() => trackEvent('clubhouse_click', s.label)}>Join on Clubhouse →</a>
        </span>
      )}
    </div>
  );
}

const STATUS_TEXT = { 'on-track': 'On track', close: 'Nearly there', behind: 'Catch up', done: 'Finished' } as const;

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
