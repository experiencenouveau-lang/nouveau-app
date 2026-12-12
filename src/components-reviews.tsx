import { useEffect, useState } from 'preact/hooks';
import { BookReviews, MAX_REVIEW, fetchReviews, postReview } from './lib/reviews';
import { useDisplayName, useMember } from './lib/hooks';
import { STAGING } from './lib/track';

function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span class="stars" aria-label={`${value} out of 5`} style={{ fontSize: size }}>
      {[1, 2, 3, 4, 5].map((i) => <span class={i <= Math.round(value) ? 'on' : ''} aria-hidden="true">★</span>)}
    </span>
  );
}

/** Rating and short reviews for a book: the average, your own, and what other readers said. */
export function ReviewsCard({ title, author }: { title: string; author: string }) {
  const name = useDisplayName();
  const member = useMember();
  const canReview = STAGING || (!!member && !member.sample);   // live reviews come from linked members (spam protection)
  const [data, setData] = useState<BookReviews | null | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const apply = (d: BookReviews | null) => {
    setData(d);
    if (d?.own) { setRating(d.own.rating); setText(d.own.text); }
  };

  useEffect(() => {
    setData(undefined); setRating(0); setText(''); setEditing(false); setMsg('');
    fetchReviews(title, author).then(apply).catch(() => setData(null));
  }, [title, author]);

  async function submit(e: Event) {
    e.preventDefault();
    if (!rating || busy) return;
    setBusy(true); setMsg('');
    try {
      const d = await postReview(title, author, rating, text, name);
      if (!d) throw new Error('refused');
      apply(d); setEditing(false); setMsg(data?.own ? 'Review updated' : 'Thanks for your review');
    } catch { setMsg("Couldn't post. Check your connection and try again."); }
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    try { const d = await postReview(title, author, 0, '', name); apply(d); setRating(0); setText(''); setEditing(false); setMsg('Review removed'); }
    catch { setMsg("Couldn't remove it. Try again."); }
    setBusy(false);
  }

  const others = (data?.reviews ?? []).filter((r) => !r.mine);
  const showForm = data !== undefined && data !== null && (!data.own || editing);

  return (
    <div class="reviews">
      <div class="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <p class="eyebrow" style={{ margin: 0 }}>Reviews</p>
        {data && data.count > 0 && <span class="row small" style={{ gap: 6, whiteSpace: "nowrap" }}><Stars value={data.avg} size={14} /> {data.avg.toFixed(1)} · {data.count} {data.count === 1 ? 'rating' : 'ratings'}</span>}
      </div>

      {data === undefined && <p class="small" style={{ marginTop: 12 }}>Loading reviews…</p>}
      {data === null && <p class="small" style={{ marginTop: 12 }}>Reviews load when you're online.</p>}

      {data?.own && !editing && (
        <div class="card review-own">
          <div class="row" style={{ justifyContent: 'space-between', gap: 8 }}>
            <span class="small"><b>Your review</b>{data.own.hidden ? ' · hidden by Nouveau' : ''}</span>
            <Stars value={data.own.rating} />
          </div>
          {data.own.text && <p class="text" style={{ marginTop: 8 }}>{data.own.text}</p>}
          <div class="row" style={{ gap: 16, marginTop: 10 }}>
            <button class="small link" onClick={() => setEditing(true)}>Edit</button>
            <button class="small link" disabled={busy} onClick={remove}>Remove</button>
          </div>
        </div>
      )}

      {showForm && !canReview && member !== undefined && (
        <div class="card review-form"><p class="small" style={{ margin: 0 }}>Members can rate and review books. <a class="link" href="#/settings">Link your membership</a> to add yours.</p></div>
      )}

      {showForm && canReview && (
        <form class="card review-form" onSubmit={submit}>
          <p class="small" style={{ margin: 0 }}>{data?.own ? 'Edit your review' : 'Rate this book'}</p>
          <div class="star-input" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((i) => (
              <button type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i > 1 ? 's' : ''}`}
                class={i <= rating ? 'on' : ''} onClick={() => setRating(i)}>★</button>
            ))}
          </div>
          <textarea class="input" rows={3} maxLength={MAX_REVIEW} placeholder="A line or two on what you thought (optional)" value={text}
            onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} aria-label="Your review" />
          <div class="row" style={{ justifyContent: 'space-between', marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
            <span class="small">{rating ? `Shown to other readers as ${name || 'A reader'}` : 'Tap a star to rate'} · {MAX_REVIEW - text.length} left</span>
            <span class="row" style={{ gap: 8 }}>
              {editing && <button type="button" class="btn btn-sm btn-ghost" onClick={() => { setEditing(false); apply(data!); }}>Cancel</button>}
              <button class="btn btn-sm" type="submit" disabled={!rating || busy}>{busy ? 'Posting…' : data?.own ? 'Save' : 'Post'}</button>
            </span>
          </div>
        </form>
      )}

      {msg && <p class="small" role="status" style={{ marginTop: 10 }}>{msg}</p>}

      {others.length > 0 && (
        <ul class="review-list">
          {others.map((r) => (
            <li>
              <div class="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <span class="small"><b>{r.name}</b>{r.from ? ` · ${r.from}` : ''}</span>
                <Stars value={r.rating} size={13} />
              </div>
              <p class="text" style={{ marginTop: 4 }}>{r.text}</p>
            </li>
          ))}
        </ul>
      )}
      {data && data.count === 0 && !data.own && <p class="small" style={{ marginTop: 10 }}>No reviews yet. Be the first.</p>}
    </div>
  );
}
