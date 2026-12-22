import { useState } from 'preact/hooks';
import { useBooks } from '../lib/hooks';
import { Book, patchBook, removeBook } from '../lib/db';
import { useCatalogue } from '../lib/catalogue';
import { ReadingPlan, SessionList } from '../components-club';
import { go } from '../lib/router';
import { IconBack } from '../lib/icons';
import { ReviewsCard } from '../components-reviews';
import { MissingFile, useHasLocalFile } from '../components-sync';
import { InsightCard } from '../components-insight';
import { ttsSupported } from '../lib/tts';
import { AddBookSheet, ConfirmSheet, EditBookSheet, Cover, FooterIcon, Progress, UpdatePageSheet, pct } from '../components';

export function Back({ to = '/library' }: { to?: string }) {
  return (
    <button class="row small" style={{ gap: 4, marginBottom: 24 }} onClick={() => (history.length > 1 ? history.back() : go(to))}>
      <span style={{ width: 18, height: 18, display: 'inline-flex' }}><IconBack /></span> Back
    </button>
  );
}

const layout = { display: 'grid', gridTemplateColumns: 'minmax(110px, 160px) 1fr', gap: 28, alignItems: 'start' } as const;

export function BookDetail({ id }: { id: string }) {
  const hasFile = useHasLocalFile(id);
  const books = useBooks();
  const [updating, setUpdating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const { catalogue } = useCatalogue();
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
            {book.kind === 'elsewhere'
              ? <button class="btn" onClick={() => setUpdating(true)}>Update page</button>
              : hasFile === false ? null
              : book.kind === 'audio'
                ? <a class="btn" href={`#/listen/${book.id}`}>{(book.audioPos ?? 0) > 0 ? 'Continue listening' : 'Start listening'}</a>
                : <>
                  <a class="btn" href={`#/read/${book.id}`}>{book.progress > 0 ? 'Continue reading' : 'Start reading'}</a>
                  {ttsSupported() && <a class="btn btn-ghost" href={`#/listen/${book.id}`}>Listen</a>}
                </>}
            {book.finishedAt
              ? <>
                <button class="btn btn-ghost" onClick={() => patchBook(book.id, readAgainPatch(book))}>Read again</button>
                <button class="btn btn-ghost" onClick={() => patchBook(book.id, { finishedAt: undefined })}>Mark as reading</button>
              </>
              : <button class="btn btn-ghost" onClick={() => patchBook(book.id, { finishedAt: Date.now(), progress: 1, currentPage: book.totalPages ?? book.currentPage })}>Mark as finished</button>}
          </div>
          {hasFile !== false && <p class="small" style={{ marginTop: 16 }}>{book.kind === 'epub' ? 'Book file stored on this device. Your place syncs to your other devices.' : book.kind === 'audio' ? 'Audio file stored on this device. Your place syncs to your other devices.' : 'Reading elsewhere. Progress logged by page.'}</p>}
        </div>
      </div>
      <MissingFile book={book} />
      <InsightCard title={book.title} author={book.author} pages={book.kind === 'elsewhere' ? book.totalPages : undefined} />
      <section class="section"><ReviewsCard title={book.title} author={book.author} /></section>

      <div style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid var(--line)' }}>
        <button class="small" style={{ marginRight: 20 }} onClick={() => setEditing(true)}>Edit details</button>
        <button class="small" style={{ color: '#B4441A' }} onClick={() => setConfirming(true)}>Remove from my library</button>
      </div>
      <FooterIcon />
      {updating && <UpdatePageSheet book={book} onClose={() => setUpdating(false)} />}
      {editing && <EditBookSheet book={book} onClose={() => setEditing(false)} />}
      {confirming && <ConfirmSheet title="Remove this book?" text="It leaves your library and your reading position is deleted, on this device and on your other linked devices." action="Remove" onConfirm={remove} onClose={() => setConfirming(false)} />}
    </div>
  );
}

export function ClubBookDetail({ id }: { id: string }) {
  const books = useBooks();
  const [adding, setAdding] = useState(false);
  const { catalogue, clubhouse } = useCatalogue();
  const c = catalogue.find((x) => x.id === id);
  if (!c) return <div class="page"><Back /><p class="text">Book not found.</p></div>;
  const mine = books?.find((b) => b.catalogueId === c.id);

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
              ? <a class="btn" href={mine.kind === 'epub' ? `#/read/${mine.id}` : mine.kind === 'audio' ? `#/listen/${mine.id}` : `#/book/${mine.id}`}>Continue · {pct(mine.progress)}</a>
              : <button class="btn" onClick={() => setAdding(true)}>Start reading</button>}
          </div>
        </div>
      </div>

      {mine && (
        <section class="section">
          <p class="eyebrow">Reading plan</p>
          <ReadingPlan book={c} mine={mine} />
        </section>
      )}

      <InsightCard title={c.title} author={c.author} />

      <section class="section">
        <p class="eyebrow">Sessions</p>
        <SessionList book={c} clubhouse={clubhouse} />
      </section>

      <section class="section"><ReviewsCard title={c.title} author={c.author} /></section>

      <FooterIcon />
      {adding && <AddBookSheet onClose={() => setAdding(false)} shelf="nouveau" catalogueId={c.id} presetTitle={c.title} presetAuthor={c.author} coverUrl={c.coverUrl} preferElsewhere />}
    </div>
  );
}

/** Starts a new read: keeps every earlier finish date, resets the place for the new read. Quiz results are stored separately and stay as they are. */
export function readAgainPatch(book: Book): Partial<Book> {
  return {
    pastFinishes: [...(book.pastFinishes ?? []), ...(book.finishedAt ? [book.finishedAt] : [])],
    finishedAt: undefined, progress: 0, lastReadAt: Date.now(),
    ...(book.kind === 'elsewhere' ? { currentPage: 0 } : {}),
    ...(book.kind === 'epub' ? { cfi: undefined, chapter: undefined } : {}),
    ...(book.kind === 'audio' ? { audioPos: 0, chapter: undefined } : {}),
  };
}
