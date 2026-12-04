import { useEffect, useState } from 'preact/hooks';
import { go, useRoute } from './lib/router';
import { IconClub, IconHome, IconLibrary, IconSettings } from './lib/icons';
import { initCatalogue } from './lib/catalogue';
import { getSettings, saveSettings } from './lib/db';
import { linkWithKey, refreshMember, sampleMember, saveMember } from './lib/member';
import { useMember, useSettings } from './lib/hooks';
import { FeedbackWidget, Toast } from './components';
import { trackVisit } from './lib/track';
import { Home } from './screens/Home';
import { Library } from './screens/Library';
import { BookDetail, ClubBookDetail } from './screens/BookDetail';
import { Reader } from './screens/Reader';
import { Club } from './screens/Club';
import { Settings } from './screens/Settings';
import { Welcome } from './screens/Welcome';
import { QuizPlay } from './screens/QuizPlay';

const NAV = [
  { href: '/', label: 'Home', icon: IconHome, match: (p: string) => p === '/' },
  { href: '/library', label: 'Library', icon: IconLibrary, match: (p: string) => p.startsWith('/library') || p.startsWith('/book') || p.startsWith('/club/') },
  { href: '/club', label: 'Club', icon: IconClub, match: (p: string) => p === '/club' || p.startsWith('/quiz') },
  { href: '/settings', label: 'Settings', icon: IconSettings, match: (p: string) => p.startsWith('/settings') },
];

async function markOnboarded() { const s = await getSettings(); if (!s.onboarded) await saveSettings({ ...s, onboarded: true }); }

/** Handles "#member=<key>" from the welcome emails, and "#sample-member" for the preview. */
async function handleIncomingLink(setToast: (t: string) => void) {
  const h = location.hash.replace(/^#/, '');
  if (h === 'sample-member') {
    await saveMember(sampleMember());
    await markOnboarded();
    setToast('Preview: linked to a sample member');
    go('/');
    return;
  }
  const m = h.match(/^member=([a-f0-9]{32})$/);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search + '#/');  // keep the key out of history
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  try {
    const member = await linkWithKey(m[1]);
    if (member) { await markOnboarded(); setToast(`Welcome, ${member.firstName}. Your membership is linked.`); }
    else setToast("That link didn't work. Request a new one in Settings.");
  } catch {
    setToast("Couldn't reach Nouveau. Check your connection and open the link again.");
  }
}

export function App() {
  const path = useRoute();
  const settings = useSettings();
  const member = useMember();
  const [toast, setToast] = useState('');
  const [linking, setLinking] = useState(/^#(member=|sample-member)/.test(location.hash));

  useEffect(() => {
    handleIncomingLink(setToast).finally(() => setLinking(false));
    initCatalogue();
    refreshMember();
    const on = () => { if (/^#(member=|sample-member)/.test(location.hash)) handleIncomingLink(setToast); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => { trackVisit(); }, [path]);

  if (!settings || member === undefined) return null;
  const parts = path.split('/').filter(Boolean);

  // First run: link the membership or continue as a guest.
  if (!settings.onboarded && !member && !linking) return <><Welcome /><FeedbackWidget raised={false} /></>;

  if (parts[0] === 'read' && parts[1]) return <Reader id={parts[1]} />;

  let screen;
  switch (parts[0]) {
    case 'library': screen = <Library tab={parts[1]} />; break;
    case 'book': screen = <BookDetail id={parts[1]} />; break;
    case 'club': screen = parts[1] ? <ClubBookDetail id={parts[1]} /> : <Club />; break;
    case 'quiz': screen = parts[1] ? <QuizPlay id={parts[1]} /> : <Club />; break;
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
      <FeedbackWidget />
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );
}
