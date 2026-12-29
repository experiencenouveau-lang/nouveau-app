import { clear, createStore } from 'idb-keyval';
import { useEffect, useState } from 'preact/hooks';
import { Settings as S, getBooks, getLog, getSettings, saveSettings } from '../lib/db';
import { readingRecordCsv } from '../lib/findbook';
import { useBooks, useMember } from '../lib/hooks';
import { GUIDE_URL, unlinkMember } from '../lib/member';
import { ConfirmSheet, FooterIcon, LinkMembership, Toast } from '../components';
import { STAGING, trackEvent } from '../lib/track';
import { PassportPage } from '../components-passport';
import { DevicesCard } from '../components-sync';
import { RemindersCard } from '../components-reminders';
import { leaveClub, MyClub, setClubEmail, useClub } from '../lib/leagueclub';
import { MyClubCard } from '../components-myclub';
import { useHomeClub, useClubsOn, useHostCode } from '../lib/clubspace';
import { BUILD_DATE, checkForUpdate } from '../lib/update';

export function Settings() {
  const host = useHostCode();
  const clubsOn = useClubsOn();
  const [s, setS] = useState<S | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [toast, setToast] = useState('');
  const [confirming, setConfirming] = useState<'clear' | 'unlink' | 'leave' | null>(null);
  const club = useClub();
  const { inClub, canFollow } = useHomeClub();
  const books = useBooks();
  const member = useMember();
  useEffect(() => { getSettings().then((x) => { setS(x); setNameDraft(x.name ?? ''); }); }, []);
  if (!s) return null;

  const update = async (patch: Partial<S>) => { const n = { ...s, ...patch }; setS(n); await saveSettings(n); };

  async function saveName(e: Event) {
    e.preventDefault();
    await update({ name: nameDraft.trim() || undefined });
    trackEvent(nameDraft.trim() ? 'name_override' : 'name_reset');
    setToast(nameDraft.trim() ? 'Name saved' : member ? `Using your sign-up name, ${member.firstName}` : 'Name cleared');
  }

  async function clearAll() {
    setConfirming(null);
    if (club) leaveClub();
    // Every store the app keeps on this device (books, membership and club, quiz results, club spaces and host access).
    // Empty each store rather than deleting the databases: a delete waits for every open connection (another tab,
    // a background sync) and the reloaded app would then hang on a blank screen behind it.
    await Promise.all(['nouveau', 'nouveau-member', 'nouveau-quiz', 'nouveau-clubs'].map((db) =>
      clear(createStore(db, 'kv')).catch(() => { /* store not created on this device */ })));
    try { localStorage.clear(); } catch { /* storage blocked */ }
    setToast('All data cleared');
    setTimeout(() => { location.hash = '#/'; location.reload(); }, 800);
  }

  const signupName = member?.firstName;
  const clubSection = club && (
        <section class="section">
          <p class="eyebrow">League club</p>
          <MyClubCard club={club} onLeave={() => setConfirming('leave')} />
          {clubsOn && <ClubEmailCard club={club} setToast={setToast} />}
          {canFollow && (
            <label class="card row" style={{ gap: 14, alignItems: 'flex-start', cursor: 'pointer', marginTop: 12 }}>
              <input type="checkbox" checked={!!s.followNouveau} style={{ width: 22, height: 22, marginTop: 2, flex: 'none', accentColor: '#E07A2E' }}
                onChange={async (e) => { const on = (e.target as HTMLInputElement).checked; await update({ followNouveau: on }); setToast(on ? "Nouveau's books and events are back" : `Showing only ${club.name}`); }} />
              <span><span class="h3" style={{ display: 'block' }}>Also follow Nouveau</span>
                <span class="small">Show Nouveau's book of the month, sessions and events below your club's. Your club stays first.</span></span>
            </label>
          )}
        </section>
  );
  const overriding = !!s.name && !!signupName && s.name !== signupName;

  async function downloadRecord() {
    const csv = readingRecordCsv(await getBooks(), await getLog());
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `Nouveau reading record ${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <div class="page">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <h1 class="h1">Settings</h1>

      {inClub && clubSection}
      <section class="section">
        <p class="eyebrow">{inClub ? 'Nouveau membership' : 'Membership'}</p>
        {member ? (
          <PassportPage member={member} name={s.name?.trim() || member.firstName} books={books} onUnlink={() => setConfirming('unlink')}
            note={member.sample ? (STAGING ? 'Testing copy' : 'Preview sample') : undefined} />
        ) : (
          <div class="card">
            <p class="h3">{inClub ? 'Also a Nouveau member?' : 'Link your membership'}</p>
            <p class="text" style={{ marginTop: 4 }}>Signed up on the website? We'll email you a 6-digit code that brings in your name, city and membership.</p>
            <LinkMembership />
            <p class="small" style={{ marginTop: 14 }}>Already signed in on another device? <a class="link" href="#/pair">Link with another device</a></p>
          </div>
        )}
      </section>

      {member && !member.sample && !STAGING && <section class="section"><p class="eyebrow">Your devices</p><DevicesCard /></section>}
      {!inClub && clubSection}



      <section class="section">
        <p class="eyebrow">Name in the app</p>
        <form onSubmit={saveName} style={{ maxWidth: 420 }}>
          <div class="field" style={{ marginTop: 0 }}>
            <label for="nm">{signupName ? 'Overrides your sign-up name' : 'Used for your greeting'}</label>
            <div class="row" style={{ gap: 8, alignItems: 'stretch' }}>
              <input id="nm" class="input" style={{ flex: 1 }} value={nameDraft} placeholder={signupName ?? 'First name'}
                onInput={(e) => setNameDraft((e.target as HTMLInputElement).value)} />
              <button class="btn btn-sm" type="submit">Save</button>
            </div>
          </div>
        </form>
        {overriding && (
          <p class="small" style={{ marginTop: 10 }}>
            Showing "{s.name}" instead of "{signupName}". <button class="link" onClick={async () => { setNameDraft(''); await update({ name: undefined }); setToast(`Using your sign-up name, ${signupName}`); }}>Use sign-up name</button>
          </p>
        )}
        {signupName && !s.name && <p class="small" style={{ marginTop: 10 }}>Leave blank to use your sign-up name, {signupName}.</p>}
      </section>

      <section class="section">
        <p class="eyebrow">Reading reminders</p>
        <RemindersCard />
      </section>

      {s && (
        <section class="section">
          <p class="eyebrow">Privacy</p>
          <label class="card row" style={{ gap: 14, alignItems: 'flex-start', cursor: 'pointer' }}>
            <input type="checkbox" checked={s.newsletterReading !== false} style={{ width: 22, height: 22, marginTop: 2, flex: 'none', accentColor: '#E07A2E' }}
              onChange={async (e) => { const next = { ...s, newsletterReading: (e.target as HTMLInputElement).checked }; await saveSettings(next); setS(next); setToast(next.newsletterReading ? 'Your reading note is back on' : 'No reading note in your newsletter'); }} />
            <span><span class="h3" style={{ display: 'block' }}>Reading in my newsletter</span>
              <span class="small">If your membership is linked, La sélection du mois includes a short note on books you finished and quizzes you completed. Only you see it, and only good news.</span></span>
          </label>
        </section>
      )}

      {s && (
        <section class="section">
          <p class="eyebrow">Help Nouveau grow</p>
          <label class="card row" style={{ gap: 14, alignItems: 'flex-start', cursor: 'pointer' }}>
            <input type="checkbox" checked={!!s.shareStats} style={{ width: 22, height: 22, marginTop: 2, flex: 'none', accentColor: '#E07A2E' }}
              onChange={async (e) => { const next = { ...s, shareStats: (e.target as HTMLInputElement).checked }; await saveSettings(next); setS(next); setToast(next.shareStats ? 'Thank you. Sharing anonymous stats.' : 'Stopped sharing stats'); }} />
            <span><span class="h3" style={{ display: 'block' }}>Share anonymous reading stats</span>
              <span class="small">Once a week: whether you read, how far you are in the book of the month (in quarters), quizzes taken and whether you're in a club. No names, emails or other books. Helps us show authors and partners that Nouveau readers finish books.</span></span>
          </label>
        </section>
      )}

      {clubsOn && (host || club) && (
        <section class="section">
          <p class="eyebrow">Run a club</p>
          <div class="card row" style={{ justifyContent: 'space-between' }}>
            <div><p class="h3">{host ? 'Host tools' : 'Are you a club host?'}</p><p class="small" style={{ marginTop: 2 }}>{host ? 'Your book of the month, events, quizzes and members.' : 'Use the host code from your League approval email.'}</p></div>
            <a class="btn btn-sm" style={{ whiteSpace: 'nowrap', flex: 'none' }} href="#/host">{host ? 'Open' : 'Enter code'}</a>
          </div>
        </section>
      )}

      <section class="section">
        <p class="eyebrow">Help</p>
        <a class="card help-card" href={GUIDE_URL} target="_blank" rel="noopener">
          <span class="h3">How to use Nouveau</span>
          <span class="text" style={{ display: 'block', marginTop: 4 }}>Step-by-step guides: your Home Screen, signing in, reading, quizzes, reminders and more.</span>
        </a>
        <UpdateRow />
      </section>

      <section class="section">
        <p class="eyebrow">Storage</p>
        <ul class="list">
          <li><span class="text">Books on this device</span><span class="h3">{books?.length ?? 0}</span></li>
          <li><span class="text">Book and audio files</span><span class="h3">This device only</span></li>
          <li><span class="text">Library and progress</span><span class="h3">{member ? 'Synced to your account' : 'This device only'}</span></li>
        </ul>
        <button class="btn btn-sm btn-ghost" style={{ marginTop: 16 }} onClick={downloadRecord}>Download my reading record (CSV)</button>
        <p class="small" style={{ margin: '6px 0 0' }}>Your books, progress, finish dates and minutes read each month. Made on this device.</p>
        <button class="small" style={{ marginTop: 20, color: '#B4441A' }} onClick={() => setConfirming('clear')}>Clear all data on this device</button>
      </section>

      <FooterIcon />
      {confirming === 'clear' && <ConfirmSheet title="Clear all data?" text={member ? "Everything on this device is deleted and it is unlinked. Your synced library stays with your account: link again with your email to get it back." : "All books, reading positions and reading time on this device will be deleted. This cannot be undone."} action="Clear data" onConfirm={clearAll} onClose={() => setConfirming(null)} />}
      {confirming === 'leave' && club && <ConfirmSheet title={`Leave ${club.name}?`} text="Your books and reading stay on this device. You can rejoin any time with your club's link." action="Leave club" onConfirm={async () => { setConfirming(null); await leaveClub(); setToast(`You've left ${club.name}`); }} onClose={() => setConfirming(null)} />}
      {confirming === 'unlink' && <ConfirmSheet title="Unlink this device?" text="Your books stay on this device. You can link again any time with your email." action="Unlink" onConfirm={async () => { setConfirming(null); await unlinkMember(); setToast('Membership unlinked'); }} onClose={() => setConfirming(null)} />}
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );
}

function UpdateRow() {
  const [state, setState] = useState<'' | 'checking' | 'updating' | 'latest' | 'unavailable'>('');
  const msg = { '': '', checking: 'Checking…', updating: 'Updating now. The app will restart in a moment.', latest: "You're on the latest version.", unavailable: 'Updates are checked when you open the app online.' }[state];
  return (
    <div class="card" style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 160 }}>
        <span class="h3">App version</span>
        <span class="small" style={{ display: 'block', marginTop: 2 }}>{BUILD_DATE ? `Updated ${BUILD_DATE}` : 'Nouveau'}{msg ? ` · ${msg}` : ''}</span>
      </div>
      <button class="btn btn-ghost btn-sm" disabled={state === 'checking' || state === 'updating'}
        onClick={async () => { setState('checking'); setState(await checkForUpdate()); }}>Check for updates</button>
    </div>
  );
}

/** Settings › Your club: the optional email the club's hosts can use for club updates. Never shown to other members. */
function ClubEmailCard({ club, setToast }: { club: MyClub; setToast: (t: string) => void }) {
  const [value, setValue] = useState(club.email ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  useEffect(() => setValue(club.email ?? ''), [club.email]);
  async function save(next: string) {
    setBusy(true);
    const r = await setClubEmail(next);
    setBusy(false);
    if (r === 'email') { setErr(true); return; }
    if (r === 'offline') { setToast("Couldn't reach Nouveau. Try again when you're online."); return; }
    setToast(next.trim() ? `${club.name}'s hosts can email you club updates` : 'Email removed from your club');
  }
  return (
    <form class="card" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); void save(value); }}>
      <label class="h3" for="my-club-email" style={{ display: 'block' }}>Email for club updates (optional)</label>
      <p class="small" style={{ margin: '4px 0 10px' }}>Your club's hosts can see it and use it for club news. Nouveau doesn't use it to market to you.</p>
      <input id="my-club-email" class="input" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={value} aria-invalid={err}
        onInput={(e) => { setValue((e.target as HTMLInputElement).value); setErr(false); }} />
      {err && <p class="small" role="alert" style={{ marginTop: 6, color: '#B4441A' }}>Check the email, or leave it blank.</p>}
      <div class="actions" style={{ justifyContent: 'flex-start' }}>
        <button class="btn btn-sm" disabled={busy || value.trim() === (club.email ?? '')}>Save</button>
        {club.email && <button type="button" class="btn btn-sm btn-ghost" disabled={busy} onClick={() => { setValue(''); void save(''); }}>Remove email</button>}
      </div>
    </form>
  );
}
