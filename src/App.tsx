import { useRoute } from './lib/router';
import { IconHome, IconLibrary, IconQuiz, IconSettings } from './lib/icons';
import { Home } from './screens/Home';
import { Library } from './screens/Library';
import { BookDetail, ClubBookDetail } from './screens/BookDetail';
import { Reader } from './screens/Reader';
import { Quiz } from './screens/Quiz';
import { Settings } from './screens/Settings';

const NAV = [
  { href: '/', label: 'Home', icon: IconHome, match: (p: string) => p === '/' },
  { href: '/library', label: 'Library', icon: IconLibrary, match: (p: string) => p.startsWith('/library') || p.startsWith('/book') || p.startsWith('/club') },
  { href: '/quiz', label: 'Quiz', icon: IconQuiz, match: (p: string) => p.startsWith('/quiz') },
  { href: '/settings', label: 'Settings', icon: IconSettings, match: (p: string) => p.startsWith('/settings') },
];

export function App() {
  const path = useRoute();
  const parts = path.split('/').filter(Boolean);

  // The reader is full screen, without navigation.
  if (parts[0] === 'read' && parts[1]) return <Reader id={parts[1]} />;

  let screen;
  switch (parts[0]) {
    case 'library': screen = <Library tab={parts[1]} />; break;
    case 'book': screen = <BookDetail id={parts[1]} />; break;
    case 'club': screen = <ClubBookDetail id={parts[1]} />; break;
    case 'quiz': screen = <Quiz />; break;
    case 'settings': screen = <Settings />; break;
    default: screen = <Home />;
  }

  return (
    <div class="shell">
      <nav class="sidebar" aria-label="Main">
        <img class="wordmark" src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" />
        {NAV.map((n) => (
          <a class="side-link" href={`#${n.href}`} aria-current={n.match(path) ? 'page' : undefined}><n.icon />{n.label}</a>
        ))}
      </nav>
      <main class="main">{screen}</main>
      <nav class="tabs" aria-label="Main">
        {NAV.map((n) => (
          <a class="tab" href={`#${n.href}`} aria-current={n.match(path) ? 'page' : undefined}><n.icon />{n.label}<span class="tab-dot" /></a>
        ))}
      </nav>
    </div>
  );
}
