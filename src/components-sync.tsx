// Sync status, linking another device (QR or code) and adding a book's file on this device.
import { useEffect, useRef, useState } from 'preact/hooks';
import qrcode from 'qrcode-generator';
import { Book, hasLocalFile } from './lib/db';
import { importEpub } from './lib/epub';
import { claimPairing } from './lib/member';
import { cleanPairCode, pairLink, startPairing, syncNow, useSyncState } from './lib/sync';
import { trackEvent } from './lib/track';

const ago = (t?: number) => {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString();
};

/** Settings card for linked members: sync status and "Link another device". */
export function DevicesCard() {
  const s = useSyncState();
  const [showing, setShowing] = useState(false);
  const line = s.status === 'syncing' ? 'Syncing…'
    : s.status === 'offline' ? "You're offline. Changes sync when you're back online."
    : s.status === 'error' ? `Couldn't sync${s.at ? `. Last synced ${ago(s.at)}` : ''}. We'll try again.`
    : s.at ? `Synced ${ago(s.at)}` : 'Not synced yet';
  return (
    <div class="card">
      <p class="h3">Your devices</p>
      <p class="text" style={{ marginTop: 4 }}>Your library, reading positions, reviews, reminders and passport follow you to every device you link. Book and audio files stay on each device.</p>
      <p class="small" style={{ marginTop: 10 }} role="status">{line}</p>
      <div class="actions" style={{ justifyContent: 'flex-start', marginTop: 14 }}>
        <button class="btn btn-sm" onClick={() => { setShowing(true); trackEvent('pair_open'); }}>Link another device</button>
        <button class="btn btn-sm btn-ghost" disabled={s.status === 'syncing'} onClick={() => syncNow()}>Sync now</button>
      </div>
      {showing && <PairShowSheet onClose={() => setShowing(false)} />}
    </div>
  );
}

function QR({ text }: { text: string }) {
  const svg = (() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); })();
  return <div class="qr" role="img" aria-label="QR code to link another device" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** On the signed-in device: a QR and a code the new device scans or types. */
function PairShowSheet({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const [left, setLeft] = useState(0);
  const load = async () => {
    setCode(undefined);
    try { const p = await startPairing(); setCode(p ? p.code : null); setLeft(p ? p.expiresIn : 0); } catch { setCode(null); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(t);
  }, [code]);
  // The other device may have linked: pull its changes when this sheet closes.
  const close = () => { syncNow(); onClose(); };
  return (
    <div class="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="pair-title">
        <p class="h3" id="pair-title">Link another device</p>
        <p class="text" style={{ marginTop: 6 }}>On the other device, open Nouveau and tap <b>Link with another device</b>. Then scan this code or type the letters below.</p>
        {code === undefined && <p class="small" style={{ marginTop: 18 }}>Getting a code…</p>}
        {code === null && <p class="text" style={{ marginTop: 18 }}>Couldn't get a code. Check your connection and try again.</p>}
        {code && left > 0 && (
          <div class="pair-box">
            <QR text={pairLink(code)} />
            <p class="pair-code" aria-label={`Code ${code.split('').join(' ')}`}>{code.slice(0, 4)}-{code.slice(4)}</p>
            <p class="small">Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}. Works once.</p>
          </div>
        )}
        {code && left === 0 && <p class="text" style={{ marginTop: 18 }}>This code has expired.</p>}
        <div class="actions">
          {(code === null || (code && left === 0)) && <button class="btn" onClick={load}>New code</button>}
          <button class="btn btn-ghost" onClick={close}>Done</button>
        </div>
        <p class="small" style={{ marginTop: 12 }}>Only show this code to yourself: it signs the other device in as you.</p>
      </div>
    </div>
  );
}

/** On the new device: scan the QR with the camera, or type the code. */
export function PairScreen({ initial, onDone }: { initial?: string; onDone: (toast?: string) => void }) {
  const [code, setCode] = useState(initial ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [scanning, setScanning] = useState(false);
  const clean = cleanPairCode(code);

  async function link(c = clean) {
    if (busy || c.length !== 8) return;
    setBusy(true); setMsg('');
    try {
      const r = await claimPairing(c);
      if (r && typeof r === 'object') {
        trackEvent('pair_linked');
        const { getSettings, saveSettings } = await import('./lib/db');
        const s = await getSettings(); if (!s.onboarded) await saveSettings({ ...s, onboarded: true });
        await syncNow();
        onDone(`Linked as ${r.firstName}. Your library is here.`);
        return;
      }
      setMsg(r === 'expired' ? 'That code has expired or was already used. Make a new one on your other device.' : "That code didn't work. Check it and try again.");
    } catch { setMsg("Couldn't reach Nouveau. Check your connection and try again."); }
    setBusy(false);
  }
  useEffect(() => { if (initial && cleanPairCode(initial).length === 8) link(cleanPairCode(initial)); }, []);

  return (
    <div class="welcome">
      <img class="wordmark" src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" />
      <div style={{ marginTop: 32 }}>
        <p class="eyebrow">Link with another device</p>
        <h1>Bring your <span class="accent underline">library</span> here.</h1>
        <p class="text" style={{ marginTop: 14 }}>On a device where you're already signed in, go to <b>Settings › Your devices › Link another device</b>. Then scan its QR code or type its code here.</p>
        {scanning
          ? <Scanner onCode={(t) => { setScanning(false); const c = cleanPairCode(t); setCode(c); link(c); }} onCancel={(err) => { setScanning(false); if (err) setMsg(err); }} />
          : <button class="btn" style={{ marginTop: 22 }} onClick={() => { setMsg(''); setScanning(true); }}>Scan QR code</button>}
        <form style={{ marginTop: 22 }} onSubmit={(e) => { e.preventDefault(); link(); }}>
          <label class="small" for="pair-code">Or type the code</label>
          <div class="row" style={{ gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <input id="pair-code" class="input code-input" style={{ letterSpacing: 3, textTransform: 'uppercase', flexBasis: 190 }} maxLength={9} placeholder="ABCD-2345"
              autoCapitalize="characters" autoComplete="off" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
            <button class="btn" type="submit" disabled={busy || clean.length !== 8}>{busy ? 'Linking…' : 'Link'}</button>
          </div>
        </form>
        {msg && <p class="text" role="status" style={{ marginTop: 12, color: '#B4441A' }}>{msg}</p>}
        <button class="small link" style={{ marginTop: 24 }} onClick={() => onDone()}>Not now</button>
      </div>
    </div>
  );
}

/** Camera QR scanner (works in the Home Screen app too). */
function Scanner({ onCode, onCancel }: { onCode: (text: string) => void; onCancel: (err?: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stream: MediaStream | undefined, raf = 0, stopped = false;
    (async () => {
      try {
        const { default: jsQR } = await import('jsqr');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        const v = video.current!; v.srcObject = stream; v.setAttribute('playsinline', ''); await v.play();
        const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        const tick = () => {
          if (stopped) return;
          if (v.readyState >= 2 && v.videoWidth) {
            const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * w);
            canvas.width = w; canvas.height = h; ctx.drawImage(v, 0, 0, w, h);
            const found = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
            if (found && /#pair=|^[A-Za-z0-9-]{8,9}$/.test(found.data)) { stopped = true; onCode(found.data); return; }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) {
        onCancel((e as Error).name === 'NotAllowedError' ? 'Camera access was blocked. Type the code instead, or allow the camera in your settings.' : "Couldn't open the camera. Type the code instead.");
      }
    })();
    return () => { stopped = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (
    <div class="scanner">
      <video ref={video} muted playsInline aria-label="Camera view" />
      <div class="scanner-frame" aria-hidden="true" />
      <button class="btn btn-sm btn-ghost scanner-cancel" onClick={() => onCancel()}>Cancel</button>
    </div>
  );
}

/** Whether a book's file is on this device (undefined while checking). */
export function useHasLocalFile(id: string) {
  const [here, setHere] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    const check = () => hasLocalFile(id).then(setHere);
    check(); window.addEventListener('nv:files', check);
    return () => window.removeEventListener('nv:files', check);
  }, [id]);
  return here;
}

/** Book page: this book is in the library but its file isn't on this device. */
export function MissingFile({ book }: { book: Book }) {
  const [here, setHere] = useState<boolean | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const check = () => hasLocalFile(book.id).then(setHere);
    check(); window.addEventListener('nv:files', check);
    return () => window.removeEventListener('nv:files', check);
  }, [book.id]);
  if (here !== false || (book.kind !== 'epub' && book.kind !== 'audio')) return null;
  const audio = book.kind === 'audio';
  const nParts = book.parts?.length ?? 1;
  async function pick(files: File[]) {
    if (!files.length) return;
    setBusy(true); setMsg('');
    try {
      if (audio) { const { attachAudio } = await import('./lib/audio'); await attachAudio(files, book.id); }
      else await importEpub(files[0], { existingId: book.id });
      trackEvent('file_reattached', book.kind);
    } catch (e) {
      const m = String((e as Error).message || '');
      setMsg(m.startsWith('parts:') ? `This audiobook has ${nParts} files. Select all ${nParts} together.` : audio ? "That file couldn't be added. Use an MP3, M4A or M4B audiobook." : "That file couldn't be opened. Use the book's EPUB file (not copy-protected).");
    }
    setBusy(false);
  }
  return (
    <div class="notice missing-file">
      <p class="h3">Add the {audio ? 'audio' : 'book'} file on this device</p>
      <p class="text" style={{ marginTop: 4 }}>
        This {audio ? 'audiobook' : 'book'} came from your other device. Files stay on each device, so add {book.fileName ? <b>{book.fileName}</b> : 'the file'}{audio && nParts > 1 ? ' (select them all at once)' : ''} once here
        (from Files, iCloud Drive or Google Drive). {audio ? "You'll carry on from where you stopped listening." : "You'll pick up on the same page."}
      </p>
      <input ref={input} type="file" accept={audio ? 'audio/*,.m4b,.m4a,.mp3' : '.epub,application/epub+zip'} multiple={audio && nParts > 1} hidden onChange={(e) => pick(Array.from((e.target as HTMLInputElement).files ?? []))} />
      <button class="btn btn-sm" style={{ marginTop: 12 }} disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Adding…' : 'Add the file'}</button>
      {msg && <p class="small" role="status" style={{ marginTop: 8, color: '#B4441A' }}>{msg}</p>}
    </div>
  );
}
