import { useEffect, useState } from 'preact/hooks';
import { QUESTION_SECONDS, findQuiz, getResults, markSent, saveResult } from '../lib/quiz';

// A quiz in progress is kept, so leaving the app or reloading resumes the same question with the
// clock still running: it can't be used to restart the timer or to preview the questions.
interface Run { i: number; answers: number[]; picked: number | null; deadline: number }
const runKey = (id: string) => `nv_quiz_run_${id}`;
const loadRun = (id: string): Run | null => { try { return JSON.parse(localStorage.getItem(runKey(id)) || 'null'); } catch { return null; } };
const saveRun = (id: string, r: Run) => { try { localStorage.setItem(runKey(id), JSON.stringify(r)); } catch { /* storage full or blocked */ } };
const clearRun = (id: string) => { try { localStorage.removeItem(runKey(id)); } catch { /* ignore */ } };
const TIMED_OUT = -1;
import { identity, resendScores, submitScoreWithRetry } from '../lib/clubapi';
import { useCatalogue } from '../lib/catalogue';
import { isClubQuiz, matchesClubBook, submitClubScore } from '../lib/clubspace';
import { getSettings } from '../lib/db';
import { getMember } from '../lib/member';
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
  const [started, setStarted] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now());
  const { catalogue } = useCatalogue();
  useEffect(() => {
    if (!quiz) return;
    trackEvent('quiz_started', quiz.title);
    getResults().then((r) => setPractice(!!r[quiz.id]));
    const run = loadRun(quiz.id);
    if (run && run.i < quiz.questions.length) {
      setStarted(true); setI(run.i); setAnswers(run.answers); setPicked(run.picked); setDeadline(run.deadline);
    }
  }, [quiz?.id]);

  // The countdown. Runs on the clock, not on the screen, so switching apps doesn't pause it.
  useEffect(() => {
    if (!quiz || !started || done || picked !== null) return;
    const tick = () => {
      const t = Date.now(); setNow(t);
      if (t >= deadline) {
        const a = [...answers, TIMED_OUT];
        setPicked(TIMED_OUT); setAnswers(a);
        saveRun(quiz.id, { i, answers: a, picked: TIMED_OUT, deadline });
      }
    };
    tick();
    const h = setInterval(tick, 200);
    return () => clearInterval(h);
  }, [started, done, picked, deadline, i]);

  if (!quiz) return <div class="page"><p class="text">Quiz not found.</p><a class="link" href="#/club">Back to Club</a></div>;
  const mine = books?.find((b) => b.catalogueId === quiz.bookId) ?? books?.find((b) => matchesClubBook(quiz.bookId, b.title));
  if (books && (!mine || (mine.progress < quiz.unlockAt && !mine.pastFinishes?.length))) {
    return (
      <div class="page">
        <button class="row small" style={{ gap: 4, marginBottom: 24 }} onClick={() => go('/club')}><span style={{ width: 18, height: 18, display: 'inline-flex' }}><IconBack /></span> Club</button>
        <div class="empty"><p class="h3">This quiz is still locked</p><p class="text">It unlocks at {pct(quiz.unlockAt)} of the book, so it never spoils what you haven't read.{mine ? ` You're at ${pct(mine.progress)}.` : ''}</p><a class="btn btn-sm" href="#/club">Back to Club</a></div>
      </div>
    );
  }

  const q = quiz.questions[i];
  const score = answers.filter((a, k) => a === quiz.questions[k].answer).length;

  function start() {
    const d = Date.now() + QUESTION_SECONDS * 1000;
    setStarted(true); setI(0); setAnswers([]); setPicked(null); setDeadline(d);
    saveRun(quiz!.id, { i: 0, answers: [], picked: null, deadline: d });
  }
  function choose(k: number) {
    if (picked !== null || Date.now() >= deadline) return;
    const a = [...answers, k];
    setPicked(k); setAnswers(a);
    saveRun(quiz!.id, { i, answers: a, picked: k, deadline });
  }
  async function nextQ() {
    if (i + 1 < quiz!.questions.length) {
      const d = Date.now() + QUESTION_SECONDS * 1000;
      setI(i + 1); setPicked(null); setDeadline(d);
      saveRun(quiz!.id, { i: i + 1, answers, picked: null, deadline: d });
      return;
    }
    clearRun(quiz!.id);
    const final = answers.filter((a, k) => a === quiz!.questions[k].answer).length;
    const total = quiz!.questions.length;
    const { isFirst } = await saveResult(quiz!.id, { score: final, total, at: Date.now(), answers });
    trackEvent('quiz_completed', `${quiz!.title} · ${final}/${total}${isFirst ? '' : ' · practice'}`);
    setDone(true);
    if (!isFirst) { setRankNote('Practice round: only your first attempt counts for the leaderboard.'); return; }
    if (isClubQuiz(quiz!.id)) {                       // a League club's own quiz: scores go to the club leaderboard
      const own = books?.find((b) => b.catalogueId === quiz!.bookId) ?? books?.find((b) => matchesClubBook(quiz!.bookId, b.title));
      const s = await getSettings(), m = await getMember();
      try {
        const r = await submitClubScore(quiz!, own?.title ?? quiz!.title, final, total, s.name?.trim() || m?.firstName || 'Member');
        if (r?.ok) { await markSent(quiz!.id); setRankNote("Your score is on your club's leaderboard."); }
        else setRankNote("Your score is saved here. It couldn't reach your club's leaderboard just now.");
      } catch { setRankNote("Your score is saved here. It couldn't reach your club's leaderboard just now."); }
      return;
    }
    const me = await identity();
    if (!me) { setRankNote('Link your membership (Club tab, bottom) and this score goes to the leaderboard.'); return; }
    const bookTitle = catalogue.find((b) => b.id === quiz!.bookId)?.title ?? quiz!.bookId;
    try {
      const r = await submitScoreWithRetry(bookTitle, quiz!.title, final, total);
      if (r?.ok) { await markSent(quiz!.id); setRankNote('Your score is on the leaderboard.'); }
      else { setRankNote("Your score is saved. We'll send it to the leaderboard as soon as we can."); setTimeout(resendScores, 20000); }
    } catch { setRankNote("Your score is saved. We'll send it to the leaderboard as soon as we can."); setTimeout(resendScores, 20000); }
  }

  return (
    <div class="page">
      <button class="row small" style={{ gap: 4, marginBottom: 24 }} onClick={() => go('/club')}><span style={{ width: 18, height: 18, display: 'inline-flex' }}><IconBack /></span> Club</button>
      <p class="eyebrow">{quiz.title}{quiz.status === 'draft' ? ' · Draft' : ''}{practice && !done ? ' · Practice' : ''}</p>
      {practice && !done && !started && <p class="small" style={{ marginTop: -4, marginBottom: 12 }}>You've taken this quiz. Only your first attempt counts for the leaderboard.</p>}

      {done ? (
        <div class="quiz-done">
          <h1 class="h1"><span class="accent underline">{score}</span> of {quiz.questions.length}</h1>
          {rankNote && <p class="small" style={{ marginTop: 10 }}>{rankNote}</p>}
          <p class="text" style={{ marginTop: 16 }}>{score === quiz.questions.length ? 'Every one. Bring that energy to the meet.' : score >= quiz.questions.length / 2 ? 'Nicely read. See you at the next session.' : 'Worth a second look before the meet.'}</p>
          <div class="row" style={{ gap: 10, marginTop: 24, flexWrap: 'wrap' }}>
            <a class="btn" href="#/club">Back to Club</a>
            <button class="btn btn-ghost" onClick={() => { setI(0); setPicked(null); setAnswers([]); setDone(false); setStarted(false); clearRun(quiz.id); }}>Try again</button>
          </div>
        </div>
      ) : !started ? (
        <div class="quiz-intro">
          <h1 class="h2" style={{ fontSize: 26 }}>{quiz.questions.length} questions, {QUESTION_SECONDS} seconds each</h1>
          <p class="text" style={{ marginTop: 10 }}>The clock starts when you tap Start and keeps running if you leave the app. If time runs out on a question, it counts as wrong and we show you the answer.</p>
          {!practice && <p class="small" style={{ marginTop: 8 }}>Your first attempt is the one that counts for the leaderboard.</p>}
          <div class="actions" style={{ justifyContent: 'flex-start' }}><button class="btn" onClick={start}>Start quiz</button></div>
        </div>
      ) : (
        <>
          {(() => {
            const left = picked !== null ? 0 : Math.max(0, deadline - now), secs = Math.ceil(left / 1000);
            return (
              <div class={`quiz-timer${secs <= 5 && picked === null ? ' low' : ''}`} role="timer" aria-live="off" aria-label={`${secs} seconds left`}>
                <div class="quiz-timer-bar"><span style={{ width: `${(left / (QUESTION_SECONDS * 1000)) * 100}%` }} /></div>
                <span class="quiz-timer-num">{picked === null ? `${secs}s` : ''}</span>
              </div>
            );
          })()}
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
              <p class="h3">{picked === q.answer ? 'Correct' : picked === TIMED_OUT ? "Time's up" : 'Not quite'}</p>
              {picked === TIMED_OUT && <p class="text" style={{ marginTop: 4 }}>The answer: {q.options[q.answer]}</p>}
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
