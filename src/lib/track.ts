// Staging only: tester name from ?t=, and visits, key events and feedback sent to the staging sheet.
export const STAGING = import.meta.env.MODE === 'staging';

declare global { interface Window { STAGING_TRACK_URL?: string } }

function readTester(): string {
  let t: string | null = null;
  try { t = new URLSearchParams(location.search).get('t'); } catch { /* ignore */ }
  try { if (t) localStorage.setItem('nv_tester', t); else t = localStorage.getItem('nv_tester'); } catch { /* storage blocked */ }
  return String(t || 'unknown').replace(/[^\w .@-]/g, '').slice(0, 40) || 'unknown';
}

export const tester = STAGING ? readTester() : '';
/** Tester name as a display name, e.g. "amina" -> "Amina". */
export const testerName = tester && tester !== 'unknown' ? tester.charAt(0).toUpperCase() + tester.slice(1) : '';

const device = () => (window.innerWidth < 700 ? 'phone' : window.innerWidth < 1100 ? 'tablet' : 'desktop');
const screen = () => (location.hash.replace(/^#\/?/, '').split('/')[0] || 'home');

function send(type: string, data: Record<string, string | number | undefined>) {
  const url = window.STAGING_TRACK_URL;
  if (!STAGING || !url) return Promise.resolve(false);
  const body = JSON.stringify({ type, tester, device: device(), screen: screen(), ...data });
  return fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, keepalive: true })
    .then(() => true, () => false);
}

let lastScreen = '';
export function trackVisit() {
  const s = screen();
  if (s === lastScreen) return;
  lastScreen = s;
  send('visit', { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, referrer: document.referrer.slice(0, 200) });
}
export const trackEvent = (event: string, detail = '') => { send('event', { event, detail }); };
export const sendFeedback = (rating: string, message: string) =>
  send('feedback', { rating, message: message.slice(0, 2000), window: `${window.innerWidth}x${window.innerHeight}` });
