import { CLUBS_ON } from '../lib/clubspace';
import { useEffect, useState } from 'preact/hooks';
import { getSettings, saveSettings } from '../lib/db';
import { ClubCard, fetchClub, getClub, joinClub, MyClub } from '../lib/leagueclub';
import { getMember } from '../lib/member';
import { STAGING, testerName } from '../lib/track';

/** Opened from a club's members' link: join the app as a member of that League club. */
export function ClubJoin({ code, onDone }: { code: string; onDone: (toast?: string) => void }) {
  const [card, setCard] = useState<ClubCard | null | undefined>(undefined);
  const [current, setCurrent] = useState<MyClub | undefined>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    (async () => {
      const [s, m, c] = await Promise.all([getSettings(), getMember(), getClub()]);
      setName(s.name || m?.firstName || (STAGING ? testerName : ''));
      setCurrent(c);
      try { setCard(await fetchClub(code)); } catch { setOffline(true); setCard(null); }
    })();
  }, [code]);

  async function join(e: Event) {
    e.preventDefault();
    if (!card || busy) return;
    setBusy(true);
    const s = await getSettings();
    await saveSettings({ ...s, onboarded: true, name: name.trim() || s.name });
    await joinClub(card, name.trim());
    onDone(`Welcome to ${card.name} on Nouveau.`);
  }

  const where = card ? [card.city, card.country].filter(Boolean).join(', ') : '';
  const same = current && card && current.code === card.code;

  return (
    <div class="welcome">
      <img class="wordmark" src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" />
      {card === undefined && <p class="text" style={{ marginTop: 40 }}>Opening your club&hellip;</p>}

      {card === null && (
        <div style={{ marginTop: 32 }}>
          <h1>{offline ? "Couldn't reach Nouveau" : 'This club link isn’t active'}</h1>
          <p class="text" style={{ marginTop: 16 }}>{offline
            ? 'Check your connection, then open the link again.'
            : 'Ask your club for the latest link. You can still read with Nouveau on your own.'}</p>
          <div class="actions" style={{ justifyContent: 'flex-start', marginTop: 28 }}>
            <button class="btn" onClick={() => onDone()}>Continue</button>
          </div>
        </div>
      )}

      {card && same && (
        <div style={{ marginTop: 32 }}>
          <p class="eyebrow">Nouveau League</p>
          <h1>You're already in <span class="accent underline">{card.name}</span>.</h1>
          <div class="actions" style={{ justifyContent: 'flex-start', marginTop: 28 }}>
            <button class="btn" onClick={() => onDone()}>Open the app</button>
          </div>
        </div>
      )}

      {card && !same && (
        <form style={{ marginTop: 32 }} onSubmit={join}>
          <p class="eyebrow">Nouveau League</p>
          <h1>Read with <span class="accent underline">{card.name}</span>.</h1>
          <p class="text" style={{ marginTop: 16, fontSize: 16 }}>
            {where}{card.joined ? ` · ${card.joined} already on the app` : ''}
          </p>
          <p class="text" style={{ marginTop: 12 }}>{CLUBS_ON ? 'Your club\'s book of the month, events and quizzes, with reading tools and reminders, in one free app.' : 'The League table, reading tools and reminders in one place, with quarterly trivia between clubs coming soon.'}</p>
          <div class="field" style={{ marginTop: 24 }}>
            <label for="club-name">Your first name</label>
            <input id="club-name" class="input" autoComplete="given-name" placeholder="First name" required value={name}
              onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          </div>
          {current && <p class="small" style={{ marginTop: 12 }}>This moves you from {current.name} to {card.name}.</p>}
          <div class="actions" style={{ justifyContent: 'flex-start' }}>
            <button class="btn" type="submit" disabled={busy || !name.trim()}>{busy ? 'Joining…' : `Join ${card.name}`}</button>
            <button type="button" class="btn btn-ghost" onClick={() => onDone()}>Not now</button>
          </div>
          <p class="small" style={{ marginTop: 16 }}>Your club sees how many members use the app. Your reading stays on your phone.</p>
        </form>
      )}
      <img src="brand/nouveau-icon.svg" alt="" style={{ width: 22, marginTop: 56 }} />
    </div>
  );
}
