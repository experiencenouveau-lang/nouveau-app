import { render } from 'preact';
import '@fontsource/outfit/300.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/fraunces/300-italic.css';
import '@fontsource/fraunces/400-italic.css';
import '@fontsource/dancing-script/500.css';
import '@fontsource/dancing-script/600.css';
import './styles.css';
import { App } from './App';

render(<App />, document.getElementById('app')!);

// Offline support: register the service worker when served over http(s).
// The testing copy skips it (and removes any earlier one) so testers always get the latest build.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  if (import.meta.env.MODE === 'staging') {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      if (!regs.length) return;
      Promise.all(regs.map((r) => r.unregister())).then(() => caches?.keys?.().then((ks) => Promise.all(ks.map((k) => caches.delete(k))))).then(() => location.reload());
    }).catch(() => {});
  } else {
    import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true, onRegisteredSW: (_url, r) => import('./lib/update').then((u) => u.setRegistration(r)) })).catch(() => {});
  }
}
