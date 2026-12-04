import { useEffect, useState } from 'preact/hooks';
import { findQuiz, getResults, markSent, saveResult } from '../lib/quiz';
import { identity, submitScore } from '../lib/clubapi';
import { useCatalogue } from '../lib/catalogue';
import { useBooks } from '../lib/hooks';
import { go } from '../lib/router';
import { IconBack } from '../lib/icons';
import { FooterIcon, pct } from '../components';
import { trackEvent } from '../lib/track';

export function QuizPlay({ id }: { id: string }) {
  const quiz = findQuiz(decodeURIComponent(id));
  const books = useBooks();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const [practice, setPractice] = useState(false);
  const [rankNote, setRankNote] = useState('');
  const { catalogue } = useCatalogue();
  useEffect(() => {
    if (!quiz) return;
    trackEvent('quiz_started', quiz.title);
    getResults().then((r) => setPractice(!!r[quiz.id]));
  }, [quiz?.id]);

  if (!quiz) return <div class="page"><p class="text">Quiz not found.</p><a class="link" href="#/club">Back to Club</a></div>;
  const mine = books?.find((b) => b.catalogueId === quiz.bookId);
  if (books && (!mine || mine.progress < quiz.unlockAt)) {
    return (
      <div class="page">
        <button class="row small" style={{ gap: 4, marginBottom: 24 }} onClick={() => go('/club')}><span style={{ width: 18, height: 18, display: 'inline-flex' }}><IconBack /></span> Club</button>
        <div class="empty"><p class="h3">This quiz is still locked</p><p class="text">It unlocks at {pct(quiz.unlockAt)} of the book, so it never spoils what you haven't read.{mine ? ` You're at ${pct(mine.progress)}.` : ''}</p><a class="btn btn-sm" href="#/club">Back to Club</a></div>
      </div>
    );
  }

  const q = quiz.questions[i];
  const score = answers.filter((a, k) => a === quiz.questions[k].answer).length;

  function choose(k: number) {
    if (picked !== null) return;
    setPicked(k);
    setAnswers([...answers, k]);
  }
  async function nextQ() {
    if (i + 1 < quiz!.questions.length) { setI(i + 1); setPicked(null); return; }
    const final = answers.filter((a, k) => a === quiz!.questions[k].answer).length;
    const total = quiz!.questions.length;
    const { isFirst } = await saveResult(quiz!.id, { score: final, total, at: Date.now(), answers });
    trackEvent('quiz_completed', `${quiz!.title} · ${final}/${total}${isFirst ? '' : ' · practice'}`);
    setDone(true);
    if (!isFirst) { setRankNote('Practice round: only your first attempt counts for the leaderboard.'); return; }
    const me = await identity();
    if (!me) { setRankNote('Link your membership to appear on the leaderboard.'); return; }
    const bookTitle = catalogue.find((b) => b.id === quiz!.bookId)?.title ?? quiz!.bookId;
    try {
      const r = await submitScore(bookTitle, quiz!.title, final, total);
      if (r?.ok) { await markSent(quiz!.id); setRankNote('Your score is on the leaderboard.'); }
      else setRankNote("Your score is saved here. It couldn't reach the leaderboard just now.");
    } catch { setRankNote("Your score is saved here. It couldn't reach the leaderboard just now."); }
  }

  return (
    <div class="page">
      <button class="row small" style={{ gap: 4, marginBottom: 24 }} onClick={() => go('/club')}><span style={{ width: 18, height: 18, display: 'inline-flex' }}><IconBack /></span> Club</button>
      <p class="eyebrow">{quiz.title}{quiz.status === 'draft' ? ' · Draft' : ''}{practice && !done ? ' · Practice' : ''}</p>
      {practice && !done && i === 0 && picked === null && <p class="small" style={{ marginTop: -4, marginBottom: 12 }}>You've taken this quiz. Only your first attempt counts for the leaderboard.</p>}

      {done ? (
        <div class="quiz-done">
          <h1 class="h1"><span class="accent underline">{score}</span> of {quiz.questions.length}</h1>
          {rankNote && <p class="small" style={{ marginTop: 10 }}>{rankNote}</p>}
          <p class="text" style={{ marginTop: 16 }}>{score === quiz.questions.length ? 'Every one. Bring that energy to the meet.' : score >= quiz.questions.length / 2 ? 'Nicely read. See you at the next session.' : 'Worth a second look before the meet.'}</p>
          <div class="row" style={{ gap: 10, marginTop: 24, flexWrap: 'wrap' }}>
            <a class="btn" href="#/club">Back to Club</a>
            <button class="btn btn-ghost" onClick={() => { setI(0); setPicked(null); setAnswers([]); setDone(false); }}>Try again</button>
          </div>
        </div>
      ) : (
        <>
          <div class="quiz-progress" aria-label={`Question ${i + 1} of ${quiz.questions.length}`}>
            {quiz.questions.map((_, k) => <span class={k < i ? 'done' : k === i ? 'now' : ''} />)}
          </div>
          <h1 class="h2" style={{ marginTop: 20, fontSize: 24 }}>{q.q}</h1>
          <div class="quiz-options" role="list">
            {q.options.map((o, k) => {
              const state = picked === null ? '' : k === q.answer ? 'right' : k === picked ? 'wrong' : 'dim';
              return <button role="listitem" class={`quiz-opt ${state}`} onClick={() => choose(k)} disabled={picked !== null}>{o}</button>;
            })}
          </div>
          {picked !== null && (
            <div class="notice" style={{ marginTop: 16 }}>
              <p class="h3">{picked === q.answer ? 'Correct' : 'Not quite'}</p>
              {q.explanation && <p class="text" style={{ marginTop: 4 }}>{q.explanation}</p>}
            </div>
          )}
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn" disabled={picked === null} onClick={nextQ}>{i + 1 < quiz.questions.length ? 'Next question' : 'See my score'}</button>
          </div>
        </>
      )}
      {quiz.status === 'draft' && <p class="small" style={{ marginTop: 32 }}>Draft quiz: questions are being checked before launch.</p>}
      <FooterIcon />
    </div>
  );
}
