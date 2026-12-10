import { useEffect, useState } from 'preact/hooks';
import { Insight, getInsight, readingTime } from './lib/insight';
import { BookReviews, fetchReviews } from './lib/reviews';

/** "About this book": synopsis, facts, subjects and what Nouveau readers think. */
export function InsightCard({ title, author, blurb, pages: knownPages, compact }: { title: string; author: string; blurb?: string; pages?: number; compact?: boolean }) {
  const [ins, setIns] = useState<Insight | null | undefined>(undefined);
  const [rev, setRev] = useState<BookReviews | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    setIns(undefined); setRev(null); setOpen(false);
    getInsight(title, author).then((v) => live && setIns(v)).catch(() => live && setIns(null));
    fetchReviews(title, author).then((r) => live && setRev(r)).catch(() => {});
    return () => { live = false; };
  }, [title, author]);

  const synopsis = (blurb?.trim() || ins?.synopsis || '').trim();
  const pages = knownPages || ins?.pages || 0;
  const facts = [ins?.year && `First published ${ins.year}`, pages && `${pages} pages`, readingTime(pages)].filter(Boolean) as string[];
  const highlight = rev?.reviews.filter((r) => r.text.length > 20).sort((a, b) => b.rating - a.rating)[0];
  if (ins === undefined && !blurb) return <div class="insight"><p class="eyebrow">About this book</p><p class="small">Looking this book up…</p></div>;
  if (!synopsis && !facts.length && !rev?.count) return null;
  const long = synopsis.length > (compact ? 160 : 320);
  return (
    <div class={`insight${compact ? ' compact' : ''}`}>
      <p class="eyebrow">About this book</p>
      {synopsis && (
        <p class={`text insight-syn${long && !open ? ' clamp' : ''}`}>{synopsis}</p>
      )}
      {long && <button class="small link" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
      {facts.length > 0 && <p class="small insight-facts">{facts.join(' · ')}</p>}
      {!compact && ins?.subjects && ins.subjects.length > 0 && <div class="insight-tags">{ins.subjects.map((s) => <span class="tag">{s}</span>)}</div>}
      {rev && rev.count > 0 && (
        <div class="insight-club">
          <p class="small"><span class="stars-inline" aria-hidden="true">★</span> <b>{rev.avg.toFixed(1)}</b> from {rev.count} Nouveau {rev.count === 1 ? 'reader' : 'readers'}</p>
          {!compact && highlight && <blockquote class="insight-quote">“{highlight.text}” <cite>{highlight.name}{highlight.from ? `, ${highlight.from}` : ''}</cite></blockquote>}
        </div>
      )}
      {!compact && synopsis && <p class="small insight-src">{blurb?.trim() || ins?.edited ? 'Synopsis by Nouveau' : 'Synopsis from Open Library'}</p>}
    </div>
  );
}
