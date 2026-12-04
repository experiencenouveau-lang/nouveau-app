import { useState } from 'preact/hooks';
import { useBooks } from '../lib/hooks';
import { catalogue } from '../lib/catalogue';
import { go } from '../lib/router';
import { AddBookSheet, BookTile, Cover, FooterIcon, Progress } from '../components';

const TABS = [
  { id: 'nouveau', label: 'Nouveau' },
  { id: 'league', label: 'League' },
  { id: 'mine', label: 'My books' },
];

export function Library({ tab = 'nouveau' }: { tab?: string }) {
  const books = useBooks();
  const [adding, setAdding] = useState(false);
  const active = TABS.some((t) => t.id === tab) ? tab : 'nouveau';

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
        {active === 'nouveau' && (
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
        )}

        {active === 'league' && (
          <div class="empty">
            <p class="h3">League titles are on the way</p>
            <p class="text">Partner clubs read the same books, then face off in quarterly trivia. The shared titles appear here once the League is confirmed.</p>
          </div>
        )}

        {active === 'mine' && books && (books.length ? (
          <div class="grid-books">{books.map((b) => <BookTile book={b} />)}</div>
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
