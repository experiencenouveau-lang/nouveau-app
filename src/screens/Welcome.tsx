import { useState } from 'preact/hooks';
import { getSettings, saveSettings } from '../lib/db';
import { LinkMembership } from '../components';
import { STAGING, testerName, trackEvent } from '../lib/track';

/** First run: link the website membership, or continue as a guest with a name. */
export function Welcome() {
  const [mode, setMode] = useState<'choose' | 'link' | 'guest'>('choose');
  const [name, setName] = useState(STAGING ? testerName : '');

  async function finish(e?: Event) {
    e?.preventDefault();
    const s = await getSettings();
    trackEvent(mode === 'guest' ? 'onboard_guest' : 'onboard_skip', name.trim() ? 'named' : '');
    await saveSettings({ ...s, onboarded: true, name: name.trim() || s.name });
    location.hash = '#/';
  }

  return (
    <div class="welcome">
      <img class="wordmark" src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" />
      <h1>Read together, <span class="accent underline">wherever</span> you are.</h1>
      <p class="text" style={{ marginTop: 20, fontSize: 16 }}>Your reading, this month's book and every session, in one place.</p>

      {mode === 'choose' && (
        <div style={{ marginTop: 36, display: 'grid', gap: 10 }}>
          <button class="btn" onClick={() => { setMode('link'); trackEvent('onboard_link_start'); }}>I've signed up on the website</button>
          <a class="btn btn-ghost" href="#/pair">Link with another device</a>
          <button class="btn btn-ghost" onClick={() => setMode('guest')}>Continue without linking</button>
        </div>
      )}

      {mode === 'link' && (
        <div style={{ marginTop: 32 }}>
          <p class="h3">Link your membership</p>
          <p class="text" style={{ marginTop: 4 }}>We'll email you a 6-digit code. Enter it here to bring in your name, city and membership.</p>
          <LinkMembership />
          <button class="small" style={{ marginTop: 20 }} onClick={() => finish()}>Skip for now</button>
        </div>
      )}

      {mode === 'guest' && (
        <form style={{ marginTop: 32 }} onSubmit={finish}>
          <div class="field">
            <label for="guest-name">What should we call you?</label>
            <input id="guest-name" class="input" autoComplete="given-name" placeholder="First name" value={name}
              onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          </div>
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn" type="submit">Start reading</button>
            <button type="button" class="btn btn-ghost" onClick={() => setMode('choose')}>Back</button>
          </div>
          <p class="small" style={{ marginTop: 16 }}>You can link your membership later in Settings.</p>
        </form>
      )}

      <img src="brand/nouveau-icon.svg" alt="" style={{ width: 22, marginTop: 56 }} />
    </div>
  );
}
