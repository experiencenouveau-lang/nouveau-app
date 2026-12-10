// Keeps the installed app (Home Screen) up to date. A new version is downloaded in the background and the
// app reloads itself onto it. Phones only look for a new version when the app starts from scratch, so we
// also check whenever the app comes back to the screen, every hour, and when the member taps "Check for updates".
declare const __BUILD_DATE__: string;
export const BUILD_DATE = typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : '';

let reg: ServiceWorkerRegistration | undefined;
let last = 0;

export function setRegistration(r: ServiceWorkerRegistration | undefined) {
  reg = r;
  if (!r) return;
  const check = () => { if (Date.now() - last > 10 * 60000) { last = Date.now(); r.update().catch(() => {}); } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setInterval(check, 60 * 60000);
}

/** 'updating': a newer version is installing and the app will reload; 'latest': already up to date. */
export async function checkForUpdate(): Promise<'updating' | 'latest' | 'unavailable'> {
  if (!reg) return 'unavailable';
  try {
    last = Date.now();
    await reg.update();
    if (reg.installing || reg.waiting) {
      reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => location.reload(), 4000);   // in case the automatic reload doesn't happen
      return 'updating';
    }
    return 'latest';
  } catch { return 'unavailable'; }
}
