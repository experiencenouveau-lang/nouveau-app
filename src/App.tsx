import { useEffect, useState } from 'preact/hooks';
import { go, useRoute } from './lib/router';
import { IconClub, IconHome, IconLibrary, IconSettings } from './lib/icons';
import { initCatalogue, currentBookId } from './lib/catalogue';
import { resendScores } from './lib/clubapi';
import { sendStats } from './lib/stats';
import { getSettings, saveSettings } from './lib/db';
import { linkWithKey, refreshMember, sampleMember, saveMember } from './lib/member';
import { useMember, useSettings } from './lib/hooks';
import { FeedbackWidget, SignedInToast, Toast } from './components';
import { trackEvent, trackVisit } from './lib/track';
import { isReadingTime } from './lib/reminders';
import { dayKey, getBooks } from './lib/db';
import { Home } from './screens/Home';
import { Library } from './screens/Library';
import { BookDetail, ClubBookDetail } from './screens/BookDetail';
import { Reader } from './screens/Reader';
import { Club } from './screens/Club';
import { Settings } from './screens/Settings';
import { Timer } from './screens/Timer';
import { Welcome } from './screens/Welcome';
import { QuizPlay } from './screens/QuizPlay';
import { ClubJoin } from './screens/ClubJoin';
import { PairScreen } from './components-sync';
import { Listen, MiniPlayer } from './screens/Listen';
import { startSync } from './lib/sync';
import { migrateLocalFiles } from './lib/db';
import { CODE_RE, refreshClub } from './lib/leagueclub';
import { CLUBS_ON, primeClubQuizzes, syncClubShelf, useClubsOn } from './lib/clubspace';
import { Host } from './screens/Host';

const NAV = [
  { href: '/', label: 'Home', icon: IconHome, match: (p: string) => p === '/' },
  { href: '/library', label: 'Library', icon: IconLibrary, match: (p: string) => p.startsWith('/library') || p.startsWith('/book') || p.startsWith('/club/') },
  { href: '/club', label: 'Club', icon: IconClub, match: (p: string) => p === '/club' || p.startsWith('/quiz') },
  { href: '/settings', label: 'Settings', icon: IconSettings, match: (p: string) => p.startsWith('/settings') || p.startsWith('/host') },
];

async function markOnboarded() { const s = await getSettings(); if (!s.onboarded) await saveSettings({ ...s, onboarded: true }); }

/** Handles "#member=<key>" from the welcome emails, and "#sample-member" for the preview. */
async function handleIncomingLink(setToast: (t: string) => void) {
  const h = location.hash.replace(/^#/, '');
  if (h === 'sample-member' && import.meta.env.MODE !== 'production') {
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

/** "#pair=<code>" from a QR scanned with the phone's camera: link this device. */
function takePairCode(): string | null {
  const m = location.hash.match(/^#pair=([A-Za-z0-9-]{8,9})$/);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search + '#/');
  return m[1];
}

/** "#host=<code>" from a club host's approval email: returns the code and clears it from the address. */
function takeHostCode(): string | null {
  const m = location.hash.match(/^#host=([A-Za-z0-9]{12})$/);
  if (!m || !CLUBS_ON) return null;
  history.replaceState(null, '', location.pathname + location.search + '#/');   // keep the code out of history; the effect below opens #/host
  return m[1].toUpperCase();
}

/** "#club=<code>" from a League club's members' link: returns the code and clears it from the address. */
function takeClubCode(): string | null {
  const m = location.hash.match(/^#club=([A-Za-z2-9]{8})$/);
  if (!m || !CODE_RE.test(m[1])) return null;
  history.replaceState(null, '', location.pathname + location.search + '#/');
  return m[1].toUpperCase();
}

export function App() {
  const path = useRoute();
  const clubsOn = useClubsOn();
  const settings = useSettings();
  const member = useMember();
  const [toast, setToast] = useState('');
  const [linking, setLinking] = useState(/^#(member=|sample-member)/.test(location.hash));
  const [clubCode, setClubCode] = useState<string | null>(() => takeClubCode());
  const [pairCode, setPairCode] = useState<string | null>(() => takePairCode());
  const [hostCode, setHostCode] = useState<string | null>(() => takeHostCode());

  useEffect(() => {
    handleIncomingLink(setToast).finally(() => setLinking(false));
    migrateLocalFiles().finally(startSync);
    initCatalogue().then(() => { resendScores(); sendStats(currentBookId()); });
    window.addEventListener('online', () => resendScores());
    window.addEventListener('nv:member', () => resendScores());   // a quiz taken before linking reaches the leaderboard once linked
    void syncClubShelf();                                          // Read your own clubs: what I'm reading and my month
    window.addEventListener('nv:log', () => void syncClubShelf());
    refreshMember();
    refreshClub();
    primeClubQuizzes();
    const on = () => {
      if (/^#(member=|sample-member)/.test(location.hash)) handleIncomingLink(setToast);
      const c = takeClubCode(); if (c) setClubCode(c);
      const p = takePairCode(); if (p) setPairCode(p);
      const h = takeHostCode(); if (h) setHostCode(h);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => { if (hostCode) go('/host'); }, [hostCode]);
  useEffect(() => { trackVisit(); }, [path]);

  // In-app reading nudge: once per reading slot, while the app is open.
  const [nudge, setNudge] = useState<{ href: string; title: string } | null>(null);
  useEffect(() => {
    const check = async () => {
      const s = await getSettings();
      if (!s.reminders || !isReadingTime(s.reminders)) return;
      const key = 'nv_nudged_' + dayKey();
      try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* storage blocked */ }
      const books = (await getBooks()).filter((b) => !b.finishedAt).sort((a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt));
      const b = books[0];
      const target = b ? { href: b.kind === 'epub' ? `#/read/${b.id}` : b.kind === 'audio' ? `#/listen/${b.id}` : `#/book/${b.id}`, title: b.title } : { href: '#/library', title: '' };
      setNudge(target);
      trackEvent('reminder_shown');
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState !== 'visible')
          new Notification('Reading time', { body: target.title ? `Pick up ${target.title} where you left off.` : 'Time to read with Nouveau.', icon: 'icon-192.png' });
      } catch { /* notifications not available */ }
    };
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, []);

  if (!settings || member === undefined) return null;
  const parts = path.split('/').filter(Boolean);

  // Linking this device from another one (QR or code).
  if (pairCode !== null || parts[0] === 'pair') return <PairScreen initial={pairCode ?? undefined} onDone={(t) => { setPairCode(null); if (t) setToast(t); go('/'); }} />;

  // A League club's members' link.
  if (clubCode) return <ClubJoin code={clubCode} onDone={(t) => { setClubCode(null); if (t) setToast(t); go(t && clubsOn ? '/club' : '/'); }} />;

  // A club host opening their host link before using the app: host tools first, the welcome later.
  if (clubsOn && (hostCode || parts[0] === 'host') && !settings.onboarded && !member) return <main class="main"><Host key={hostCode ?? 'stored'} initial={hostCode ?? undefined} />{toast && <Toast text={toast} onDone={() => setToast('')} />}</main>;

  // First run: link the membership or continue as a guest.
  if (!settings.onboarded && !member && !linking) return <><Welcome /><FeedbackWidget raised={false} /></>;

  if (parts[0] === 'read' && parts[1]) return <Reader id={parts[1]} />;

  let screen;
  switch (parts[0]) {
    case 'library': screen = <Library tab={parts[1]} />; break;
    case 'book': screen = <BookDetail id={parts[1]} />; break;
    case 'listen': screen = <Listen id={parts[1]} />; break;
    case 'club': screen = parts[1] ? <ClubBookDetail id={parts[1]} /> : <Club />; break;
    case 'quiz': screen = parts[1] ? <QuizPlay id={parts[1]} /> : <Club />; break;
    case 'settings': screen = <Settings />; break;
    case 'timer': screen = <Timer bookId={parts[1]} />; break;
    case 'host': screen = clubsOn ? <Host key={hostCode ?? 'stored'} initial={hostCode ?? undefined} /> : <Home />; break;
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
      <MiniPlayer hidden={parts[0] === 'listen'} />
      <nav class="tabs" aria-label="Main">
        {NAV.map((n) => (
          <a class="tab" href={`#${n.href}`} aria-current={n.match(path) ? 'page' : undefined}><n.icon />{n.label}<span class="tab-dot" /></a>
        ))}
      </nav>
      {nudge && (
        <div class="nudge" role="status">
          <span><b>Reading time.</b> {nudge.title ? `Pick up ${nudge.title}.` : 'Choose a book to start.'}</span>
          <span class="row" style={{ gap: 8 }}>
            <a class="btn btn-sm" href={nudge.href} onClick={() => setNudge(null)}>{nudge.title ? 'Continue' : 'Library'}</a>
            <button class="icon-btn" aria-label="Dismiss" onClick={() => setNudge(null)}>×</button>
          </span>
        </div>
      )}
      <FeedbackWidget />
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
      <SignedInToast />
    </div>
  );
}
