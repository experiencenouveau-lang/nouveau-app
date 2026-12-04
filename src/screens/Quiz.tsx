import { FooterIcon } from '../components';

export function Quiz() {
  return (
    <div class="page">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <h1 class="h1">Quiz</h1>
      <p class="text" style={{ marginTop: 12, maxWidth: 480 }}>Test what you remember, on your own or against other clubs.</p>

      <div class="section" style={{ display: 'grid', gap: 12 }}>
        <div class="card">
          <span class="tag">Club</span>
          <p class="h3" style={{ marginTop: 12 }}>Book of the month quiz</p>
          <p class="text" style={{ marginTop: 6 }}>Short quizzes by chapter range for the Nouveau read, unlocked as you progress.</p>
        </div>
        <div class="card">
          <span class="tag">League</span>
          <p class="h3" style={{ marginTop: 12 }}>League trivia</p>
          <p class="text" style={{ marginTop: 6 }}>Timed rounds on the quarter's shared titles. Scores count toward your club's standing.</p>
        </div>
      </div>

      <div class="empty section">
        <p class="h3">Quizzes arrive in the next build phase</p>
        <p class="text">This screen is a placeholder while the reader and library are finished.</p>
      </div>
      <FooterIcon />
    </div>
  );
}
