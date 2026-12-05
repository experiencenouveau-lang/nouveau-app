import { useEffect, useState } from 'preact/hooks';
import { getSettings, saveSettings } from './lib/db';
import { DAY_LABELS, Reminders, defaultReminders, describe, googleCalendarUrl, icsFile, nextOccurrence } from './lib/reminders';
import { IconCalendar } from './lib/icons';
import { trackEvent } from './lib/track';

const ORDER = [1, 2, 3, 4, 5, 6, 0];   // Monday first

/** Settings card: choose reading days and time, then add them to the phone's calendar. */
export function RemindersCard() {
  const [r, setR] = useState<Reminders | null>(null);
  const [saved, setSaved] = useState<Reminders | null>(null);
  const [note, setNote] = useState('');
  const [perm, setPerm] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');

  useEffect(() => { getSettings().then((s) => { setR(s.reminders ?? defaultReminders); setSaved(s.reminders ?? null); }); }, []);
  if (!r) return null;

  const toggleDay = (d: number) => setR({ ...r, days: r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d] });
  const dirty = JSON.stringify(r) !== JSON.stringify(saved);

  async function save() {
    if (!r!.days.length) { setNote('Pick at least one day.'); return; }
    const s = await getSettings();
    await saveSettings({ ...s, reminders: r! });
    setSaved(r); setNote('Saved. Now add it to your calendar so your phone reminds you.');
    trackEvent('reminders_saved', describe(r!));
  }
  async function off() {
    const s = await getSettings();
    const { reminders, ...rest } = s;
    await saveSettings(rest);
    setSaved(null); setR(defaultReminders); setNote('Reminders turned off. Remove the event from your calendar too, if you added it.');
    trackEvent('reminders_off');
  }
  function addToCalendar() {
    const url = URL.createObjectURL(icsFile(saved!));
    const a = document.createElement('a');
    a.href = url; a.download = 'nouveau-reading-time.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setNote('On iPhone, tap "Add All" in the calendar screen that opens. The alert repeats on your reading days.');
    trackEvent('reminders_calendar', 'ics');
  }
  async function askPermission() {
    try { const p = await Notification.requestPermission(); setPerm(p); } catch { /* not supported here */ }
  }

  const next = saved ? nextOccurrence(saved) : null;

  return (
    <div class="card">
      <p class="h3">Set your reading times</p>
      <p class="text" style={{ marginTop: 4 }}>{saved ? describe(saved) : 'Choose the days and time you want to read.'}</p>
      {next && !dirty && <p class="small" style={{ marginTop: 2 }}>Next: {next.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}</p>}

      <div class="chips" style={{ marginTop: 16 }} role="group" aria-label="Reading days">
        {ORDER.map((d) => <button class="chip" aria-pressed={r.days.includes(d)} onClick={() => toggleDay(d)}>{DAY_LABELS[d]}</button>)}
      </div>
      <div class="row" style={{ gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
        <div class="field" style={{ marginTop: 0, flex: '1 1 140px' }}>
          <label for="rt">Time</label>
          <input id="rt" class="input" type="time" value={r.time} onInput={(e) => setR({ ...r, time: (e.target as HTMLInputElement).value || r.time })} />
        </div>
        <div class="field" style={{ marginTop: 0, flex: '1 1 140px' }}>
          <label for="rm">For</label>
          <select id="rm" class="input" value={String(r.minutes)} onChange={(e) => setR({ ...r, minutes: Number((e.target as HTMLSelectElement).value) })}>
            {[15, 20, 30, 45, 60].map((m) => <option value={m}>{m} minutes</option>)}
          </select>
        </div>
      </div>
      <label class="row" style={{ gap: 10, marginTop: 14, cursor: 'pointer' }}>
        <input type="checkbox" checked={r.inApp} onChange={(e) => setR({ ...r, inApp: (e.target as HTMLInputElement).checked })} />
        <span class="text">Also nudge me in the app when it's open</span>
      </label>

      <div class="actions" style={{ justifyContent: 'flex-start' }}>
        <button class="btn btn-sm" onClick={save} disabled={!dirty && !!saved}>{saved ? (dirty ? 'Save changes' : 'Saved') : 'Save reading times'}</button>
        {saved && <button class="btn btn-ghost btn-sm" onClick={off}>Turn off</button>}
      </div>

      {saved && !dirty && (
        <div class="notice" style={{ marginTop: 16 }}>
          <p class="h3">Get the reminder on your phone</p>
          <p class="text" style={{ marginTop: 4 }}>Your calendar will alert you at each reading time, even when Nouveau is closed.</p>
          <div class="row" style={{ gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
            <button class="btn btn-sm" onClick={addToCalendar}><span style={{ width: 16, height: 16, display: 'inline-flex' }}><IconCalendar /></span>Add to my calendar</button>
            <a class="btn btn-ghost btn-sm" href={googleCalendarUrl(saved)} target="_blank" rel="noopener" onClick={() => trackEvent('reminders_calendar', 'google')}>Google Calendar</a>
          </div>
          {perm === 'default' && saved.inApp && <button class="link" style={{ marginTop: 12 }} onClick={askPermission}>Allow notifications from Nouveau</button>}
        </div>
      )}
      {note && <p class="small" role="status" style={{ marginTop: 12 }}>{note}</p>}
    </div>
  );
}
