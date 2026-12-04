import { useState } from 'preact/hooks';
import { useBooks } from '../lib/hooks';
import { removeBook } from '../lib/db';
import { catalogue, clubhouseUrl, formatDate } from '../lib/catalogue';
import { go } from '../lib/router';
import { IconBack } from '../lib/icons';
import { AddBookSheet, ConfirmSheet, Cover, FooterIcon, Progress, UpdatePageSheet, pct } from '../components';

function Back({ to = '/library' }: { to?: string }) {
  return (
    <button class="row small" style={{ gap: 4, marginBottom: 24 }} onClick={() => (history.length > 1 ? history.back() : go(to))}>
      <span style={{ width: 18, height: 18, display: 'inline-flex' }}><IconBack /></span> Back
    </button>
  );
}

const layout = { display: 'grid', gridTemplateColumns: 'minmax(110px, 160px) 1fr', gap: 28, alignItems: 'start' } as const;

export function BookDetail({ id }: { id: string }) {
  const books = useBooks();
  const [updating, setUpdating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (!books) return null;
  const book = books.find((b) => b.id === id);
  if (!book) return <div class="page"><Back /><p class="text">This book is no longer on this device.</p></div>;
  const club = book.catalogueId ? catalogue.find((c) => c.id === book.catalogueId) : undefined;

  async function remove() {
    await removeBook(id);
    go('/library/mine');
  }

  return (
    <div class="page">
      <Back />
      <div style={layout}>
        <Cover book={book} />
        <div style={{ minWidth: 0 }}>
          {club && <span class="tag" style={{ marginBottom: 12 }}>Nouveau · {club.month}</span>}
          <h1 class="h2" style={{ fontSize: 26, marginTop: club ? 12 : 0 }}>{book.title}</h1>
          <p class="text" style={{ marginTop: 4 }}>{book.author}</p>
          <div style={{ marginTop: 20, maxWidth: 360 }}><Progress value={book.progress} /></div>
          <p class="small" style={{ marginTop: 8 }}>
            {pct(book.progress)} read{book.kind === 'elsewhere' ? ` · page ${book.currentPage} of ${book.totalPages}` : book.chapter ? ` · ${book.chapter}` : ''}
          </p>
          <div class="row" style={{ marginTop: 20, flexWrap: 'wrap', gap: 10 }}>
            {book.kind === 'epub'
              ? <a class="btn" href={`#/read/${book.id}`}>{book.progress > 0 ? 'Continue reading' : 'Start reading'}</a>
              : <button class="btn" onClick={() => setUpdating(true)}>Update page</button>}
          </div>
          <p class="small" style={{ marginTop: 16 }}>{book.kind === 'epub' ? 'Stored on this device.' : 'Reading elsewhere. Progress logged by page.'}</p>
        </div>
      </div>
      <div style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid var(--line)' }}>
        <button class="small" style={{ color: '#B4441A' }} onClick={() => setConfirming(true)}>Remove from this device</button>
      </div>
      <FooterIcon />
      {updating && <UpdatePageSheet book={book} onClose={() => setUpdating(false)} />}
      {confirming && <ConfirmSheet title="Remove this book?" text="The book and your reading position will be deleted from this device." action="Remove" onConfirm={remove} onClose={() => setConfirming(false)} />}
    </div>
  );
}

export function ClubBookDetail({ id }: { id: string }) {
  const books = useBooks();
  const [adding, setAdding] = useState(false);
  const c = catalogue.find((x) => x.id === id);
  if (!c) return <div class="page"><Back /><p class="text">Book not found.</p></div>;
  const mine = books?.find((b) => b.catalogueId === c.id);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div class="page">
      <Back />
      <div style={layout}>
        <Cover title={c.title} author={c.author} url={c.coverUrl} />
        <div style={{ minWidth: 0 }}>
          <span class="tag">{c.month}</span>
          <h1 class="h2" style={{ fontSize: 26, marginTop: 12 }}>{c.title}</h1>
          <p class="text" style={{ marginTop: 4 }}>{c.author}</p>
          <p class="text" style={{ marginTop: 16, maxWidth: 460 }}>{c.blurb}</p>
          <div class="row" style={{ marginTop: 20, flexWrap: 'wrap', gap: 10 }}>
            {mine
              ? <a class="btn" href={mine.kind === 'epub' ? `#/read/${mine.id}` : `#/book/${mine.id}`}>Continue · {pct(mine.progress)}</a>
              : <button class="btn" onClick={() => setAdding(true)}>Start reading</button>}
          </div>
        </div>
      </div>

      <section class="section">
        <p class="eyebrow">Sessions</p>
        <ul class="list">
          {c.sessions.map((s) => (
            <li style={{ opacity: s.date < today ? 0.5 : 1 }}>
              <span><span class="h3" style={{ display: 'block', fontWeight: 400 }}>{s.label}</span><span class="small">{s.time ?? 'Time to be announced'}</span></span>
              <span class="tag">{formatDate(s.date)}</span>
            </li>
          ))}
        </ul>
        <a class="link" href={clubhouseUrl} target="_blank" rel="noopener" style={{ display: 'inline-block', marginTop: 16 }}>Join the sessions on Clubhouse →</a>
      </section>

      <FooterIcon />
      {adding && <AddBookSheet onClose={() => setAdding(false)} shelf="nouveau" catalogueId={c.id} presetTitle={c.title} presetAuthor={c.author} coverUrl={c.coverUrl} />}
    </div>
  );
}
