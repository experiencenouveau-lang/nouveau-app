// Reading reminders. The dependable route on iPhone today is a repeating calendar event
// (the phone's own calendar sends the alert). In-app nudges cover the times the app is open.
export interface Reminders { days: number[]; time: string; minutes: number; inApp: boolean }

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export const defaultReminders: Reminders = { days: [1, 3, 5], time: '21:00', minutes: 30, inApp: true };

const pad = (n: number) => String(n).padStart(2, '0');

/** Next date (local) on one of the chosen days at the chosen time. */
export function nextOccurrence(r: Reminders, from = new Date()): Date | null {
  if (!r.days.length) return null;
  const [h, m] = r.time.split(':').map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i); d.setHours(h, m, 0, 0);
    if (r.days.includes(d.getDay()) && d > from) return d;
  }
  return null;
}

export function describe(r: Reminders) {
  const days = [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_LABELS[d]).join(', ');
  const [h, m] = r.time.split(':').map(Number);
  const t = new Date(2000, 0, 1, h, m).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?am/i, ' AM').replace(/\s?pm/i, ' PM');
  return `${days} at ${t}, ${r.minutes} minutes`;
}

/** A repeating calendar event with an alert at the start. Times are local ("floating"), so the event
 *  stays at the same clock time wherever the member is. */
export function icsFile(r: Reminders): Blob {
  const first = nextOccurrence(r) ?? new Date();
  const d = `${first.getFullYear()}${pad(first.getMonth() + 1)}${pad(first.getDate())}`;
  const [h, m] = r.time.split(':');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nouveau//Reading reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:nouveau-reading-${stamp}@nouveaubookclub`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${d}T${h}${m}00`,
    `DURATION:PT${r.minutes}M`,
    `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((x) => ICS_DAYS[x]).join(',')}`,
    'SUMMARY:Reading time · Nouveau',
    'DESCRIPTION:Your Nouveau reading time. Open the app to pick up where you left off.',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reading time', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ];
  return new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
}

export function googleCalendarUrl(r: Reminders): string {
  const first = nextOccurrence(r) ?? new Date();
  const end = new Date(first.getTime() + r.minutes * 60000);
  const f = (x: Date) => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
  const p = new URLSearchParams({
    action: 'TEMPLATE', text: 'Reading time · Nouveau', dates: `${f(first)}/${f(end)}`,
    details: 'Your Nouveau reading time.', recur: `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((x) => ICS_DAYS[x]).join(',')}`,
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

/** True if now is within the first 15 minutes of a reminder slot. */
export function isReadingTime(r: Reminders, now = new Date()) {
  if (!r.inApp || !r.days.includes(now.getDay())) return false;
  const [h, m] = r.time.split(':').map(Number);
  const start = new Date(now); start.setHours(h, m, 0, 0);
  const diff = now.getTime() - start.getTime();
  return diff >= 0 && diff < 15 * 60000;
}
