import { useEffect, useState } from 'preact/hooks';
import { Settings as S, getSettings, saveSettings } from '../lib/db';
import { useBooks } from '../lib/hooks';
import { ConfirmSheet, FooterIcon, Toast } from '../components';

export function Settings() {
  const [s, setS] = useState<S | null>(null);
  const [toast, setToast] = useState('');
  const [confirming, setConfirming] = useState(false);
  const books = useBooks();
  useEffect(() => { getSettings().then(setS); }, []);
  if (!s) return null;

  const update = (patch: Partial<S>) => { const n = { ...s, ...patch }; setS(n); saveSettings(n); };

  async function clearAll() {
    setConfirming(false);
    indexedDB.deleteDatabase('nouveau');
    setToast('All data cleared');
    setTimeout(() => location.reload(), 800);
  }

  return (
    <div class="page">
      <div class="mobile-head mobile-only"><img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" /></div>
      <h1 class="h1">Settings</h1>

      <section class="section">
        <p class="eyebrow">You</p>
        <div class="field" style={{ maxWidth: 360 }}>
          <label for="nm">First name</label>
          <input id="nm" class="input" value={s.name ?? ''} placeholder="Used for your greeting" onChange={(e) => { update({ name: (e.target as HTMLInputElement).value.trim() }); setToast('Saved'); }} />
        </div>
      </section>

      <section class="section">
        <p class="eyebrow">Reading reminders</p>
        <div class="card">
          <p class="h3">Set your reading times</p>
          <p class="text" style={{ marginTop: 6 }}>Pick the days and times you want a nudge to read. Arrives in the reminders phase, with notifications on iPhone once the app is installed to your home screen.</p>
        </div>
      </section>

      <section class="section">
        <p class="eyebrow">Storage</p>
        <ul class="list">
          <li><span class="text">Books on this device</span><span class="h3">{books?.length ?? 0}</span></li>
          <li><span class="text">Works offline</span><span class="h3">Yes</span></li>
        </ul>
        <button class="small" style={{ marginTop: 20, color: '#B4441A' }} onClick={() => setConfirming(true)}>Clear all data on this device</button>
      </section>

      <FooterIcon />
      {confirming && <ConfirmSheet title="Clear all data?" text="All books, reading positions and reading time on this device will be deleted. This cannot be undone." action="Clear data" onConfirm={clearAll} onClose={() => setConfirming(false)} />}
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );
}
