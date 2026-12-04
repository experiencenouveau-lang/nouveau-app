import { useEffect, useState } from 'preact/hooks';
import { Book, dayKey, getSettings } from '../lib/db';
import { useBooks, useLog } from '../lib/hooks';
import { catalogue, formatDate, nextSession } from '../lib/catalogue';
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

function streak(log: Record<string, number>) {
  let n = 0;
  const d = new Date();
  if (!(log[dayKey(d)] >= 1)) d.setDate(d.getDate() - 1); // today not started yet: count up to yesterday
  while ((log[dayKey(d)] ?? 0) >= 1) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function Home() {
  const books = useBooks();
  const log = useLog();
  const [name, setName] = useState('');
  const [updating, setUpdating] = useState<Book | null>(null);
  useEffect(() => { getSettings().then((s) => setName(s.name ?? '')); }, []);

  const reading = (books ?? []).filter((b) => !b.finishedAt).sort((a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt));
  const current = reading[0];
  const others = reading.slice(1);
  const month = catalogue.find((c) => c.current);
  const monthBook = month && (books ?? []).find((b) => b.catalogueId === month.id);
  const next = nextSession();

  return (
    <div class="page">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <p class="eyebrow">{greeting()}{name ? `, ${name}` : ''}</p>
      <h1 class="h1">Your <span class="accent underline">reading</span></h1>

      {books && (current ? (
        <div class="card section" style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
          <div style={{ width: 92, flex: 'none' }}><Cover book={current} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p class="small" style={{ margin: 0 }}>Continue reading</p>
            <p class="h3" style={{ marginTop: 4 }}>{current.title}</p>
            <p class="small" style={{ margin: '2px 0 12px' }}>{current.author}</p>
            <Progress value={current.progress} />
            <div class="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
              <span class="small">{pct(current.progress)}{current.kind === 'elsewhere' ? ` · p. ${current.currentPage} of ${current.totalPages}` : ''}</span>
              {current.kind === 'epub'
                ? <a class="btn btn-sm" href={`#/read/${current.id}`}>Continue</a>
                : <button class="btn btn-sm" onClick={() => setUpdating(current)}>Update page</button>}
            </div>
          </div>
        </div>
      ) : (
        <div class="empty section">
          <p class="h3">Nothing on your desk yet</p>
          <p class="text">Start this month's book or add one of your own from the library.</p>
          <a class="btn btn-sm" href="#/library">Open the library</a>
        </div>
      ))}

      <div class="stats section" style={{ marginTop: 16 }}>
        <div class="stat"><b>{weekMinutes(log)}</b><span>Minutes this week</span></div>
        <div class="stat"><b>{streak(log)}</b><span>Day streak</span></div>
        <div class="stat"><b>{reading.length}</b><span>In progress</span></div>
      </div>

      {month && (
        <section class="section">
          <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>This month at Nouveau</p></div>
          <a class="card" href={`#/club/${month.id}`} style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
            <div style={{ width: 64, flex: 'none' }}><Cover title={month.title} author={month.author} url={month.coverUrl} /></div>
            <div style={{ minWidth: 0 }}>
              <p class="h3">{month.title}</p>
              <p class="small" style={{ margin: '2px 0 10px' }}>{month.author}</p>
              {next && <span class="tag">{next.label} · {formatDate(next.date)}{next.time ? ` · ${next.time}` : ''}</span>}
              {monthBook && <div style={{ marginTop: 10 }}><Progress value={monthBook.progress} /></div>}
            </div>
          </a>
        </section>
      )}

      {others.length > 0 && (
        <section class="section">
          <div class="section-head"><p class="eyebrow" style={{ margin: 0 }}>Also reading</p><a class="link" href="#/library/mine">See all</a></div>
          <div class="grid-books">{others.map((b) => <BookTile book={b} />)}</div>
        </section>
      )}

      <FooterIcon />
      {updating && <UpdatePageSheet book={updating} onClose={() => setUpdating(null)} />}
    </div>
  );
}
