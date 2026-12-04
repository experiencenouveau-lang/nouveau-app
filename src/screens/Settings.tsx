import { useEffect, useState } from 'preact/hooks';
import { Settings as S, getSettings, saveSettings } from '../lib/db';
import { useBooks, useMember } from '../lib/hooks';
import { unlinkMember } from '../lib/member';
import { ConfirmSheet, FooterIcon, LinkMembership, Toast } from '../components';
import { STAGING, trackEvent } from '../lib/track';

export function Settings() {
  const [s, setS] = useState<S | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [toast, setToast] = useState('');
  const [confirming, setConfirming] = useState<'clear' | 'unlink' | null>(null);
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
    indexedDB.deleteDatabase('nouveau');
    indexedDB.deleteDatabase('nouveau-member');
    setToast('All data cleared');
    setTimeout(() => { location.hash = '#/'; location.reload(); }, 800);
  }

  const signupName = member?.firstName;
  const overriding = !!s.name && !!signupName && s.name !== signupName;

  return (
    <div class="page">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <h1 class="h1">Settings</h1>

      <section class="section">
        <p class="eyebrow">Membership</p>
        {member ? (
          <div class="access-card" aria-label="Access card">
            <div class="ac-top">
              <span class="ac-label">Access card</span>
            </div>
            <p class="ac-name"><span class="ac-underline">{(s.name?.trim() || member.firstName)}</span></p>
            <dl class="ac-grid">
              <div><dt>Status</dt><dd>{member.pioneer ? 'Pioneer' : member.status === 'member' ? 'Member' : 'Waitlist'}</dd></div>
              <div><dt>Location</dt><dd>{member.city || 'Online'}</dd></div>
              <div><dt>{member.status === 'waitlist' && !member.pioneer ? 'Signed up' : 'Member since'}</dt><dd>{member.since ? new Date(member.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not recorded'}</dd></div>
            </dl>
            <div class="ac-foot">
              <img src="brand/nouveau-wordmark-white.svg" alt="Nouveau" class="ac-wordmark" />
              <button class="ac-unlink" onClick={() => setConfirming('unlink')}>Unlink this device</button>
            </div>
            {member.sample && <p class="ac-note">{STAGING ? 'Testing copy' : 'Preview sample'}</p>}
          </div>
        ) : (
          <div class="card">
            <p class="h3">Link your membership</p>
            <p class="text" style={{ marginTop: 4 }}>Signed up on the website? We'll email you a personal link that brings in your name, city and membership.</p>
            <LinkMembership />
          </div>
        )}
      </section>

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
        <div class="card">
          <p class="h3">Set your reading times</p>
          <p class="text" style={{ marginTop: 6 }}>Pick the days and times you want a nudge to read. Arrives in the reminders phase, with notifications on iPhone once the app is added to your home screen.</p>
        </div>
      </section>

      <section class="section">
        <p class="eyebrow">Storage</p>
        <ul class="list">
          <li><span class="text">Books on this device</span><span class="h3">{books?.length ?? 0}</span></li>
          <li><span class="text">Saved on</span><span class="h3">This device only</span></li>
        </ul>
        <button class="small" style={{ marginTop: 20, color: '#B4441A' }} onClick={() => setConfirming('clear')}>Clear all data on this device</button>
      </section>

      <FooterIcon />
      {confirming === 'clear' && <ConfirmSheet title="Clear all data?" text="All books, reading positions, reading time and your linked membership on this device will be deleted. This cannot be undone." action="Clear data" onConfirm={clearAll} onClose={() => setConfirming(null)} />}
      {confirming === 'unlink' && <ConfirmSheet title="Unlink this device?" text="Your books stay on this device. You can link again any time with your email." action="Unlink" onConfirm={async () => { setConfirming(null); await unlinkMember(); setToast('Membership unlinked'); }} onClose={() => setConfirming(null)} />}
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );
}
